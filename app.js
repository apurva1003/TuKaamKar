/* TuKaamKar: sign-in, navigation, Sunday recap, settings and alerts.
   ALERTS, HONEST NOTE: there is no server on the free plan, so alerts are made by this page while it is open
   or recently running, and shown through sw.js. A closed app alerts when it is next opened.
   To add real push later: get an FCM token here, store it in users/{uid}, and send from a server. */
import { S, PEOPLE, auth, onAuthStateChanged, signInWithEmailAndPassword, signOut, connect, disconnect, setFailHandler, saveSettings, other, nameOf, patch } from "./store.js";
import { $, esc, icon, views, actions, forms, changes, openSheet, closeSheet, sheetHead, options, field, toast, render, schedule } from "./ui.js";
import { weekStart, addDays, startOfDay, dkey, fmtDue, at, DAY } from "./logic.js";
import { badge, thanksRow, openTasks, seen, settleBoth, myPart } from "./tasks.js";
import { SLOTS } from "./meals.js";
import { pendingItems } from "./shopping.js";
import "./care.js";

const TABS = [["tasks", "Tasks"], ["meals", "Meals"], ["shopping", "Shopping"], ["house", "House"], ["pets", "Pets"]];

/* ---------- Sign-in ---------- */
function showLogin(msg = "") {
  $("#app").innerHTML = `<main class="login"><form id="login"><h1>TuKaamKar</h1><p>Chores, shared. Chai, earned.</p><label class="f" for="em">Email</label><input id="em" name="em" type="email" autocomplete="username" required>
    <label class="f" for="pw">Password</label><input id="pw" name="pw" type="password" autocomplete="current-password" required><p class="err" role="alert">${esc(msg)}</p><button class="btn prim">Sign in</button></form></main>`;
}
const AUTH_ERR = { "auth/invalid-credential": "That email and password don't match.", "auth/invalid-email": "Check the email address.", "auth/network-request-failed": "You seem to be offline. Connect and try again.", "auth/too-many-requests": "Too many tries. Wait a minute and try again." };
forms.login = async f => { const em = f.em.value.trim(); try { await signInWithEmailAndPassword(auth, em, f.pw.value); } catch (e) { showLogin(AUTH_ERR[e.code] || "Couldn't sign in. Try again."); $("#em").value = em; } };
let timers = [];
onAuthStateChanged(auth, u => {
  disconnect(); timers.forEach(clearInterval); timers = []; S.user = null;
  if (!u) return showLogin();
  const me = Object.keys(PEOPLE).find(k => PEOPLE[k].email.toLowerCase() === (u.email || "").toLowerCase());
  if (!me) { signOut(auth); return showLogin("This account isn't part of TuKaamKar."); }
  S.user = u; S.me = me; const h = location.hash.slice(1); if (TABS.some(t => t[0] === h)) S.tab = h;
  $("#app").innerHTML = `<header class="top"><div><h1>TuKaamKar</h1><p id="today"></p></div><button class="icon" data-act="recap" aria-label="Weekly recap">${icon("recap")}</button><button class="icon" data-act="settings" aria-label="Settings">${icon("gear")}</button></header><div id="banner"></div><main id="view"></main><nav class="tabs" id="tabs" aria-label="Sections"></nav>`;
  firstLoad = true; connect({ onChange: schedule, onTasks: notice }); render();
  timers.push(setInterval(tick, 30000), setInterval(render, 60000));
});
setFailHandler((what, e) => toast(e.code === "permission-denied" ? `Firebase refused to ${what}. Check that the newest firestore.rules are published.` : `Couldn't ${what}. The change was undone.`, 7000));

/* ---------- Frame ---------- */
views.shell = () => {
  $("#today").textContent = new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const errs = Object.values(S.errors);
  $("#banner").innerHTML = (errs.length ? `<p class="banner" role="alert">${errs.includes("permission-denied") ? "Firebase is blocking some lists. Publish the newest firestore.rules in the Firebase console, then reopen the app." : "Couldn't load everything. Check your connection and reopen the app."}</p>` : "") + (S.online ? "" : `<p class="banner">You're offline. Changes will sync when you're back.</p>`);
  const n = { tasks: badge(), shopping: pendingItems().length };
  const html = TABS.map(([k, l]) => `<button data-act="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ""}>${icon(k)}<span>${l}</span>${n[k] ? `<b class="cnt" aria-label="${n[k]} ${k === "tasks" ? "need you" : "to buy"}">${n[k]}</b>` : ""}</button>`).join("");
  if ($("#tabs")._h !== html) { const f = document.activeElement?.closest("#tabs button")?.dataset.v; $("#tabs").innerHTML = $("#tabs")._h = html; if (f) $(`#tabs [data-v="${f}"]`).focus(); }
};
actions.tab = el => { S.tab = el.dataset.v; history.replaceState(null, "", "#" + S.tab); render(); window.scrollTo(0, 0); };
actions.close = closeSheet;

/* ---------- Sunday recap (weeks run Monday to Sunday) ---------- */
let recapBack = 0;
const recapWeek = () => { const now = new Date(); return addDays(weekStart(now), -7 * (recapBack + (now.getDay() === 1 ? 1 : 0))); }; // on Monday it opens last week
views.recapCard = () => {
  const now = new Date(), g = now.getDay(); if (g > 1) return ""; // Sunday and Monday only
  const w = dkey(g === 1 ? addDays(weekStart(now), -7) : weekStart(now)); if (seen.get("tk_recap").includes(w)) return "";
  const n = S.tasks.filter(t => t.done && t.doneAt >= weekStart(g === 1 ? addDays(now, -7) : now) && t.doneAt < (g === 1 ? weekStart(now) : now)).length;
  return `<button class="recap" data-act="recap"><b>Your week is ready</b><span>${n ? `You finished ${n} thing${n > 1 ? "s" : ""} together. Look back and set up next week.` : "Look back and set up next week."}</span>${icon("right")}</button>`;
};
actions.recap = () => { recapBack = 0; seen.add("tk_recap", dkey(recapWeek())); openSheet(recap); render(); };
actions.recapweek = el => { recapBack = Math.min(4, Math.max(0, recapBack + +el.dataset.v)); render(); };
function recap() {
  const s = recapWeek(), e = addDays(s, 7), now = new Date(), p = other(), f = d => d.toLocaleDateString([], { day: "numeric", month: "short" }), latest = recapBack === 0;
  const done = S.tasks.filter(t => t.done && t.act !== "logged" && t.doneAt >= s && t.doneAt < e).sort((a, b) => a.doneAt - b.doneAt), slipped = latest ? openTasks().filter(t => !t.paused && t.dueAt && t.dueAt < now) : [];
  const by = t => t.doneBy || t.assignee, theirs = done.filter(t => by(t) === p), shared = done.filter(t => by(t) === "both"), mine = done.filter(t => ![p, "both"].includes(by(t))), next = addDays(weekStart(now), 7), end = addDays(next, 7);
  const [ns, ne] = now.getDay() === 0 ? [next, end] : [startOfDay(now), next], ahead = openTasks().filter(t => !t.paused && t.dueAt >= ns && t.dueAt < ne && t.dueAt >= now), meals = S.meals.filter(m => m.date >= dkey(s) && m.date < dkey(e)), out = meals.filter(m => m.source !== "home").length;
  const free = Math.round((ne - ns) / DAY) * SLOTS.length - S.meals.filter(m => m.date >= dkey(ns) && m.date < dkey(ne)).length;
  const li = (t, x = "") => `<li><span>${esc(t.title)}</span>${x}</li>`;
  return sheetHead("Weekly recap") + `<div class="wk"><button class="icon" data-act="recapweek" data-v="1" aria-label="Earlier week" ${recapBack >= 4 ? "disabled" : ""}>${icon("left")}</button><h3>${f(s)} to ${f(addDays(e, -1))}</h3><button class="icon" data-act="recapweek" data-v="-1" aria-label="Later week" ${latest ? "disabled" : ""}>${icon("right")}</button></div>
    <p class="big">${done.length ? `Together you finished ${done.length} thing${done.length > 1 ? "s" : ""}.` : "Nothing was ticked off this week."}</p>${meals.length ? `<p class="hint">${meals.length - out} meals cooked at home, ${out} from outside.</p>` : ""}
    ${shared.length ? `<section class="lane both"><h3>You did together</h3><ul class="rl">${shared.map(t => li(t, t.doneBy ? thanksRow(t) : "")).join("")}</ul></section>` : ""}
    ${theirs.length ? `<section class="lane ${p}"><h3>${esc(nameOf(p))} took care of</h3><ul class="rl">${theirs.map(t => li(t, t.doneBy ? thanksRow(t) : "")).join("")}</ul></section>` : ""}
    ${mine.length ? `<section class="lane ${S.me}"><h3>You took care of</h3><ul class="rl">${mine.map(t => li(t, t.thanks?.[p] ? `<span>${t.thanks[p]}</span>` : "")).join("")}</ul></section>` : ""}
    ${slipped.length ? `<h3>Still open</h3><ul class="rl plain">${slipped.map(t => li(t, `<button class="btn" data-act="tomorrow" data-id="${t.id}">Move to tomorrow</button>`)).join("")}</ul>` : ""}
    ${latest ? `<h3>${now.getDay() === 0 ? "Next week" : "Rest of this week"}</h3>${ahead.length ? `<ul class="rl plain">${ahead.slice(0, 8).map(t => li(t, `<span class="when">${fmtDue(t.dueAt)}</span>`)).join("")}</ul>${ahead.length > 8 ? `<p class="hint">and ${ahead.length - 8} more</p>` : ""}` : `<p class="none">Nothing scheduled yet.</p>`}
    ${free > 0 ? `<p>${free} meal${free > 1 ? "s" : ""} not planned yet.</p><div class="row"><button class="btn prim" data-act="planmeals">Plan meals</button></div>` : ""}` : ""}`;
}
actions.tomorrow = el => patch("tasks", el.dataset.id, { dueAt: at(addDays(new Date(), 1), 21), act: "edited" });
actions.planmeals = () => { closeSheet(); S.tab = "meals"; history.replaceState(null, "", "#meals"); render(); window.scrollTo(0, 0); };

/* ---------- Settings and alerts ---------- */
const canNotify = () => "Notification" in window && "serviceWorker" in navigator;
const notifyOn = () => canNotify() && S.settings.notifyEnabled && Notification.permission === "granted";
actions.settings = () => openSheet(() => {
  const perm = canNotify() ? Notification.permission : "unsupported", ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  return sheetHead("Settings") + `<p class="hint">Signed in as ${esc(S.user?.email)}</p>${perm === "default" ? `<div class="row"><button class="btn prim" data-act="allow">Enable notifications</button></div>` : ""}
    ${perm === "denied" ? `<p class="err">Notifications are blocked. Allow them for this site in your browser or phone settings.</p>` : ""}${perm === "unsupported" ? `<p class="err">${ios ? "On iPhone, first add TuKaamKar to your Home Screen (Share, then Add to Home Screen) and open it from there." : "This browser can't show notifications."}</p>` : ""}
    <label class="sw"><input type="checkbox" id="non" data-change="non" ${notifyOn() ? "checked" : ""} ${perm !== "granted" ? "disabled" : ""}> Notifications on this account</label>
    ${field("lead", "Remind me before a task is due", `<select id="lead" data-change="lead">${options([[15, "15 minutes"], [60, "1 hour"], [180, "3 hours"]], S.settings.leadMinutes)}</select>`)}
    <p class="hint">Only tasks with “Alert us about this task” switched on ever alert you. Alerts need the app to be open or recently used.</p><div class="row"><button class="btn" data-act="signout">Sign out</button></div>`;
});
changes.non = e => { S.settings.notifyEnabled = e.checked; saveSettings(); };
changes.lead = e => { S.settings.leadMinutes = +e.value; saveSettings(); };
actions.signout = () => { closeSheet(); signOut(auth); };
actions.allow = async () => { if (await Notification.requestPermission() === "granted") { S.settings.notifyEnabled = true; saveSettings(); show("Notifications are on", "We'll only ping you for tasks with alerts on.", "hello"); } render(); };
async function show(title, body, tag) { if (!notifyOn()) return; const r = await navigator.serviceWorker.ready; r.showNotification(title, { body, tag, icon: "icon-192.png", badge: "icon-192.png" }); }
const once = k => { if (seen.get("tk_seen").includes(k)) return false; seen.add("tk_seen", k); return true; };
let firstLoad = true;
const SAY = { added: "added a task", edited: "changed a task", finished: "finished a task", part: "did their part. Your turn", reopened: "reopened a task", asked: "asks: can you take this one?", took: "took a task", declined: "can't take this one", thanked: "thanked you" };
function notice(before, now) { // the OTHER person did something to a task with alerts on
  settleBoth();
  if (firstLoad) { firstLoad = false; tick(); return; }
  const old = new Map(before.map(t => [t.id, t]));
  now.forEach(t => { const o = old.get(t.id), say = SAY[t.act || "edited"];
    if (!t.notificationWorthy || t.pending || t.updatedBy === S.user.uid || !say || !t.updatedAt || (o && +o.updatedAt === +t.updatedAt) || Date.now() - t.updatedAt > DAY) return;
    if (once(`chg:${t.id}:${+t.updatedAt}`)) show(`${t.updatedByName} ${say}`, t.title, "chg-" + t.id); });
  tick();
}
function tick() { // my tasks (or anyone's) that are due soon or overdue
  if (!notifyOn()) return; const now = Date.now(), lead = S.settings.leadMinutes * 6e4;
  S.tasks.filter(t => t.notificationWorthy && !t.done && !t.paused && t.dueAt && (t.assignee === S.me || t.assignee === "anyone" || (t.assignee === "both" && !myPart(t)))).forEach(t => { const due = +t.dueAt;
    if (due <= now) { if (once(`over:${t.id}:${due}`)) show("Overdue", t.title, "over-" + t.id); }
    else if (due - now <= lead && once(`soon:${t.id}:${due}`)) show("Due soon", `${t.title}, ${fmtDue(t.dueAt)}`, "soon-" + t.id); });
}

/* ---------- Events ---------- */
document.addEventListener("click", e => { const el = e.target.closest("[data-act]"); if (el && !el.disabled) actions[el.dataset.act]?.(el); });
document.addEventListener("submit", e => { if (forms[e.target.id]) { e.preventDefault(); forms[e.target.id](e.target); } });
document.addEventListener("change", e => { const el = e.target.closest("[data-change]"); if (el) changes[el.dataset.change]?.(e.target); });
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top) closeSheet(); } }); // tap outside
addEventListener("online", () => { S.online = true; render(); });
addEventListener("offline", () => { S.online = false; render(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.user) { tick(); render(); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
