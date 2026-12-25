/* TuKaamKar: sign-in, navigation and the Sunday recap. */
import { S, watchPeople, unwatchPeople, saveName, auth, onAuthStateChanged, signInWithEmailAndPassword, signOut, connect, disconnect, setFailHandler, other, nameOf } from "./store.js";
import { $, esc, icon, views, actions, forms, changes, openSheet, closeSheet, sheetHead, toast, render, schedule } from "./ui.js";
import { weekStart, addDays, startOfDay, dkey, fmtDue, evening, DAY } from "./logic.js";
import { badge, thanksRow, openTasks, seen, moveTo } from "./tasks.js";
import { SLOTS } from "./meals.js";
import { pendingItems } from "./shopping.js";
import "./care.js";
import "./calendar.js";
import { applyTheme } from "./settings.js";
import { applyHousehold } from "./household.js";
import { notice, tick, resetNotice } from "./alerts.js";

const TABS = [["tasks", "Tasks"], ["calendar", "Calendar"], ["meals", "Meals"], ["shopping", "Shopping"], ["house", "House"], ["settings", "Settings"]];

/* ---------- Sign-in ---------- */
function showLogin(msg = "") {
  $("#app").innerHTML = `<main class="login"><form id="login"><h1>TuKaamKar</h1><p>Chores, shared. Chai, earned.</p><label class="f" for="em">Email</label><input id="em" name="em" type="email" autocomplete="username" required>
    <label class="f" for="pw">Password</label><input id="pw" name="pw" type="password" autocomplete="current-password" required><p class="err" role="alert">${esc(msg)}</p><button class="btn prim">Sign in</button></form></main>`;
}
const AUTH_ERR = { "auth/invalid-credential": "That email and password don't match.", "auth/invalid-email": "Check the email address.", "auth/network-request-failed": "You seem to be offline. Connect and try again.", "auth/too-many-requests": "Too many tries. Wait a minute and try again." };
forms.login = async f => { const em = f.em.value.trim(); try { await signInWithEmailAndPassword(auth, em, f.pw.value); } catch (e) { showLogin(AUTH_ERR[e.code] || "Couldn't sign in. Try again."); $("#em").value = em; } };
let timers = [];
let loginMsg = "", started = false, naming = false;
onAuthStateChanged(auth, u => {
  disconnect(); unwatchPeople(); timers.forEach(clearInterval); timers = []; S.user = S.me = null; started = naming = false;
  if (!u) { showLogin(loginMsg); loginMsg = ""; return; }
  S.user = u; $("#app").innerHTML = `<p class="center">Warming up the kettle…</p>`;
  watchPeople((me, offline) => {
    if (me) { S.me = me; if (started) schedule(); else start(); }
    else if (started || naming) return;
    else if (offline) $("#app").innerHTML = `<p class="center">Connect to the internet to finish signing in.</p>`;
    else { naming = true; showNaming(); }
  }, e => {
    if (started) return;
    loginMsg = e.code === "permission-denied" ? "This account isn't part of TuKaamKar, or the newest firestore.rules aren't published yet." : "Couldn't sign in. Try again."; signOut(auth);
  });
});
/* First sign-in only: the name is saved in Firestore, where only the two of you can read it. */
function showNaming() {
  $("#app").innerHTML = `<main class="login"><form id="naming"><h1>TuKaamKar</h1><p>One last thing before the chai.</p><label class="f" for="nm">Your name</label><input id="nm" name="nm" maxlength="40" autocomplete="given-name" required><p class="err" role="alert"></p><button class="btn prim">Continue</button></form></main>`;
}
forms.naming = async f => {
  const v = f.nm.value.trim(), btn = f.querySelector("button"); if (!v) return; btn.disabled = true;
  try { await saveName(v); } catch (e) { console.error(e); btn.disabled = false; f.querySelector(".err").textContent = "Couldn't save your name. Check that the newest firestore.rules are published."; }
};
function start() {
  started = true; const h = location.hash.slice(1); if (TABS.some(t => t[0] === h)) S.tab = h;
  $("#app").innerHTML = `<header class="top"><div><h1>TuKaamKar</h1><p id="today"></p></div><button class="icon" data-act="recap" aria-label="Weekly recap">${icon("recap")}</button></header><div id="banner"></div><main id="view"></main><nav class="tabs" id="tabs" aria-label="Sections"></nav>`;
  resetNotice(); connect({ onChange: () => { applyHousehold(); applyTheme(); schedule(); }, onTasks: notice }); render();
  timers.push(setInterval(tick, 30000), setInterval(render, 60000));
}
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
actions.tomorrow = el => { const t = S.tasks.find(x => x.id === el.dataset.id); if (t) moveTo(t, evening(addDays(new Date(), 1))); };
actions.planmeals = () => { closeSheet(); S.tab = "meals"; history.replaceState(null, "", "#meals"); render(); window.scrollTo(0, 0); };

/* ---------- Events ---------- */
document.addEventListener("click", e => { const el = e.target.closest("[data-act]"); if (el && !el.disabled) actions[el.dataset.act]?.(el); });
document.addEventListener("submit", e => { if (forms[e.target.id]) { e.preventDefault(); forms[e.target.id](e.target); } });
document.addEventListener("change", e => { const el = e.target.closest("[data-change]"); if (el) changes[el.dataset.change]?.(e.target); });
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top) closeSheet(); } }); // tap outside
addEventListener("online", () => { S.online = true; render(); });
addEventListener("offline", () => { S.online = false; render(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.user) { tick(); render(); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
