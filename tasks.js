/* The shared board: lanes for each person, hand-offs, checklists, repeats, chore library, thank-yous. */
import { S, PEOPLE, other, nameOf, byId, newId, add, put, patch, remove, batch, serverTimestamp, deleteField, tasksReady, loadArchive, closeArchive } from "./store.js";
import { $, esc, icon, views, actions, forms, changes, openSheet, closeSheet, sheetHead, seg, whoSeg, options, field, pill, empty, subnav, toast, reduced, render } from "./ui.js";
import { nextDue, firstOn, repeatText, fmtDue, fmtDate, dayName, dkey, addDays, startOfDay, at, toInput, evening, addUnits, ago, snoozeDates, DAY } from "./logic.js";
import { LIBRARY } from "./library.js";
import { archiveCut, setting } from "./household.js";

const PRI = { low: "Low", med: "Medium", high: "High" }, THANKS = ["❤️", "🙏", "👏", "☕"];
const ui = { when: "now", who: "all", libWho: "anyone", libQ: "" };
const store = { get: k => { try { return JSON.parse(localStorage[k] || "[]"); } catch { return []; } }, add: (k, v) => { try { localStorage[k] = JSON.stringify([...store.get(k), v].slice(-200)); } catch {} } };
export const seen = store;

/* "Both" tasks: each person ticks their own part (parts.a / parts.b) and the task finishes when both have. */
export const isBoth = t => t.assignee === "both";
export const myPart = t => isBoth(t) && !t.done && !!t.parts?.[S.me];
const theirPart = t => !!t.parts?.[other()];
const willFinish = t => !t.done && (!isBoth(t) || theirPart(t));
const partsText = t => myPart(t) ? (theirPart(t) ? "Both parts done. Tap to finish" : `Your part is done. Waiting for ${esc(nameOf(other()))}`) : theirPart(t) ? `${esc(nameOf(other()))}'s part is done. Your turn` : "Needs both of you";
const did = (t, k) => t.doneBy === k || t.doneBy === "both";
const involves = (who, k) => who === k || (who === "both" && (k === "a" || k === "b"));
export const repeats = t => t.recurrence && t.recurrence !== "none";
// The last time this pet care or maintenance was done, before the task in hand.
export const previous = t => t.area === "chore" ? null : S.tasks.filter(x => x.done && x.id !== t.id && x.area === t.area && (t.area === "pet" ? x.petId === t.petId && x.kind === t.kind : x.title === t.title) && (!t.done || x.doneAt < t.doneAt)).sort((a, b) => b.doneAt - a.doneAt)[0];
/* Snoozing a daily, weekly or monthly task moves this turn only. Its real day is kept in recDays as [year, month, day]
   (recDays is otherwise used only by weekday repeats), so the next turn goes back to the usual rhythm. */
const paced = t => ["daily", "weekly", "monthly"].includes(t.recurrence);
export const anchored = t => { if (!paced(t) || t.recDays?.length !== 3 || !t.dueAt) return t; const [y, m, d] = t.recDays, x = new Date(t.dueAt); x.setFullYear(y, m - 1, d); return { ...t, dueAt: x }; };
const nextTurn = (t, skip) => { const now = new Date(), a = anchored(t); return nextDue(a, a !== t && t.dueAt > now ? t.dueAt : now, skip); };
const plainDays = t => t.recurrence === "weekdays" ? t.recDays : [];
export function moveTo(t, d) {
  const keep = paced(t) && t.dueAt && t.recDays?.length !== 3 ? { recDays: [t.dueAt.getFullYear(), t.dueAt.getMonth() + 1, t.dueAt.getDate()] } : {};
  patch("tasks", t.id, { dueAt: d, ...keep, act: "snoozed" });
}
export const steps = t => Object.entries(t.checklist || {}).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.o - b.o);
const rank = { high: 0, med: 1, low: 2 };
const byDue = (a, b) => (a.dueAt?.getTime() ?? 9e15) - (b.dueAt?.getTime() ?? 9e15) || rank[a.priority] - rank[b.priority] || a.title.localeCompare(b.title);
export const openTasks = () => S.tasks.filter(t => !t.done).sort(byDue);
const askedOfMe = () => S.tasks.filter(t => !t.done && t.handoff?.status === "asked" && t.handoff.to === S.me);
export const badge = () => askedOfMe().length + S.tasks.filter(t => !t.done && !t.paused && (t.assignee === S.me || (isBoth(t) && !myPart(t))) && t.dueAt && t.dueAt < new Date()).length;

/* ---------- Cards ---------- */
export const check = t => { const on = t.done || myPart(t); return `<button class="chk ${on ? "on" : ""}" data-act="toggle" data-id="${t.id}" aria-pressed="${on}" aria-label="${on ? "Mark not done" : isBoth(t) ? "Mark your part done" : "Mark done"}: ${esc(t.title)}">${icon("check")}</button>`; };
export function card(t, { showWho = false } = {}) {
  const late = !t.done && !t.paused && t.dueAt && t.dueAt < new Date(), st = steps(t), partner = other();
  const asked = t.handoff?.status === "asked";
  let act = ""; const prev = t.area === "pet" && !t.done && previous(t);
  if (t.done) act = (did(t, partner) ? thanksRow(t) : "") + (did(t, S.me) && t.thanks?.[partner] ? `<span class="got">${t.thanks[partner]} from ${esc(nameOf(partner))}</span>` : "");
  else if (isBoth(t)) act = `<span class="wait">${partsText(t)}</span>`;
  else if (asked) act = `<span class="wait">${t.handoff.from === S.me ? `Waiting for ${esc(nameOf(t.handoff.to))}` : `${esc(nameOf(t.handoff.from))} asked you`}</span>`;
  else if (t.assignee === S.me) act = `<button class="give" data-act="ask" data-id="${t.id}">${icon("swap")}Ask ${esc(nameOf(partner))}</button>`;
  else act = `<button class="give" data-act="take" data-id="${t.id}">${icon("swap")}I'll take it</button>`;
  if (!t.done && !t.paused) act += `<button class="give snz" data-act="snooze" data-id="${t.id}">${icon("clock")}Snooze</button>`;
  return `<article class="card ${late ? "late" : ""} ${t.done ? "fin" : ""}" data-id="${t.id}">
    ${check(t)}
    <button class="open" data-act="task" data-id="${t.id}"><span class="t">${esc(t.title)}</span>
      <span class="m">${showWho && !t.done ? pill(t.assignee) : ""}${t.done ? `<span>${t.doneBy ? esc(nameOf(t.doneBy)) + ", " : ""}${t.doneAt ? fmtDue(t.doneAt) : ""}</span>` : t.paused ? "<span>Paused</span>" : t.dueAt ? `<span class="due">${late ? "Overdue: " : ""}${fmtDue(t.dueAt)}</span>` : "<span>No date</span>"}
      ${t.area !== "chore" ? `<span>${icon(t.area === "pet" ? "pets" : "house")}<span class="vh">${t.area === "pet" ? "Pet care" : "Maintenance"}</span></span>` : ""}
      ${prev ? `<span>Last done ${fmtDate(prev.doneAt)}</span>` : ""}${!t.done && t.priority === "high" ? `<span class="hi">High priority</span>` : ""}${st.length ? `<span>${icon("tasks")}${st.filter(s => s.d).length} of ${st.length}</span>` : ""}
      ${repeats(t) && !t.done ? `<span>${icon("repeat")}<span class="vh">Repeats</span></span>` : ""}${t.notificationWorthy && !t.done ? `<span>${icon("bell")}<span class="vh">Alerts on</span></span>` : ""}${t.pending ? "<span>Syncing</span>" : ""}</span></button>
    ${act ? `<div class="act">${act}</div>` : ""}</article>`;
}
export const thanksRow = t => `<span class="thanks" role="group" aria-label="Thank ${esc(nameOf(other()))}">${THANKS.map(e => `<button data-act="thank" data-id="${t.id}" data-v="${e}" aria-pressed="${t.thanks?.[S.me] === e}" aria-label="Thank with ${e}">${e}</button>`).join("")}</span>`;

/* ---------- Board ---------- */
function forYou() {
  const p = other(), rows = [], gone = seen.get("tk_dismiss");
  askedOfMe().forEach(t => rows.push(`<div class="ask"><p><b>${esc(nameOf(p))} asks:</b> can you take “${esc(t.title)}”?${t.dueAt ? ` <span>${fmtDue(t.dueAt)}</span>` : ""}</p>${t.handoff.note ? `<p class="note">“${esc(t.handoff.note)}”</p>` : ""}
    <div class="row"><button class="btn" data-act="decline" data-id="${t.id}">Can't this time</button><button class="btn prim" data-act="accept" data-id="${t.id}">I'll take it</button></div></div>`));
  S.tasks.filter(t => !t.done && t.handoff?.status === "declined" && t.handoff.from === S.me).forEach(t => rows.push(`<div class="ask slim"><p>${esc(nameOf(p))} can't take “${esc(t.title)}”. It's still with you.</p><button class="btn" data-act="unask" data-id="${t.id}">OK</button></div>`));
  S.tasks.filter(t => t.done && did(t, S.me) && t.thanks?.[p] && Date.now() - t.doneAt < 3 * DAY && !gone.includes(t.id + t.thanks[p])).forEach(t => rows.push(`<div class="ask slim"><p>${t.thanks[p]} ${esc(nameOf(p))} thanked you for “${esc(t.title)}”</p><button class="btn" data-act="seen" data-id="${t.id + t.thanks[p]}">OK</button></div>`));
  return rows.join("");
}
const SLOT = { breakfast: "breakfast", lunch: "lunch", dinner: "dinner" };
function cooking(k) {
  return S.meals.filter(m => m.date === dkey(new Date()) && m.source === "home" && m.cook === k)
    .sort((a, b) => Object.keys(SLOT).indexOf(a.slot) - Object.keys(SLOT).indexOf(b.slot))
    .map(m => `<button class="cook" data-act="cell" data-v="${m.id}">${icon("meals")}<span>${m.cook === "both" ? "Cooking together" : "Cooking"} ${SLOT[m.slot]}${m.dish ? `: <b>${esc(m.dish)}</b>` : ""}</span></button>`).join("");
}
function lane(k, list) {
  const mine = list.filter(t => t.assignee === k), title = k === S.me ? "Your turn" : k === "both" ? "Together" : k === "anyone" ? "Up for grabs" : `${esc(nameOf(k))}'s turn`;
  const none = k === S.me ? "All done! Time for chai." : k === "anyone" ? "Nothing waiting for a volunteer." : `Nothing on ${esc(nameOf(k))}'s plate today.`;
  const food = cooking(k); if (k === "both" && !mine.length && !food) return ""; // only shown when there is something to do together
  return `<section class="lane ${k}" aria-label="${title}"><header><h2>${title}</h2>${mine.length ? `<span class="n">${mine.length}</span>` : ""}<button class="icon" data-act="new" data-v="${k}" aria-label="Add a task for ${esc(nameOf(k))}">${icon("plus")}</button></header>
    ${mine.map(t => card(t)).join("")}${food}${mine.length || food ? "" : `<p class="none">${none}</p>`}</section>`;
}
function upcoming() {
  const eod = addDays(startOfDay(new Date()), 1), groups = new Map();
  const list = openTasks().filter(t => (ui.who === "all" || involves(t.assignee, ui.who)) && (t.paused || !t.dueAt || t.dueAt >= eod));
  list.forEach(t => { const k = t.paused ? "Paused" : t.dueAt ? dayName(t.dueAt) : "No date"; groups.set(k, [...(groups.get(k) || []), t]); });
  const order = [...groups].sort((a, b) => (a[0] === "Paused") - (b[0] === "Paused"));
  return order.map(([k, l]) => `<section class="grp"><h3>${k}</h3>${l.map(t => card(t, { showWho: true })).join("")}</section>`).join("") || empty("Nothing coming up", "Enjoy the calm, or plan something from the library.", `<button class="btn prim" data-act="library">Open chore library</button>`);
}
function finished() {
  const groups = new Map(), from = archiveCut();
  S.tasks.filter(t => t.done && t.doneAt >= from && (ui.who === "all" || involves(t.doneBy || t.assignee, ui.who))).sort((a, b) => b.doneAt - a.doneAt).slice(0, 150)
    .forEach(t => { const k = dayName(t.doneAt); groups.set(k, [...(groups.get(k) || []), t]); });
  return [...groups].map(([k, l]) => `<section class="grp"><h3>${k}</h3>${l.map(t => card(t)).join("")}</section>`).join("") || empty("Nothing finished lately", "Tick one off and it shows up here.");
}
function archived() {
  const a = S.archive, cut = archiveCut(), n = setting("archiveDays");
  const head = `<div class="wk"><button class="icon" data-act="when" data-v="done" aria-label="Back to Done">${icon("left")}</button><h2>Archive<small>Finished ${n} day${n > 1 ? "s" : ""} ago or earlier</small></h2><span class="icon"></span></div>`;
  if (!a?.ready) return head + `<p class="center">Fetching the archive…</p>`;
  const months = new Map(), l = S.tasks.filter(t => t.done && t.doneAt < cut && (a.all || t.doneAt >= a.oldest) && (ui.who === "all" || involves(t.doneBy || t.assignee, ui.who))).sort((x, y) => y.doneAt - x.doneAt);
  l.forEach(t => { const k = t.doneAt.toLocaleDateString([], { month: "long", year: "numeric" }); months.set(k, [...(months.get(k) || []), t]); });
  return head + whoFilter() + ([...months].map(([k, x]) => `<section class="grp"><h3>${k}</h3>${x.map(t => card(t)).join("")}</section>`).join("") || empty("The archive is empty", `Finished tasks move here after ${n} day${n > 1 ? "s" : ""}. You can change that in Settings.`)) + (a.all ? "" : `<div class="row"><button class="btn" data-act="morearchive">Show older tasks</button></div>`);
}
const whoFilter = () => `<div class="chips" role="group" aria-label="Filter by person">${[["all", "Everyone"], ["a", PEOPLE.a.name], ["b", PEOPLE.b.name], ["anyone", "Anyone"]].map(([k, l]) => `<button class="chip ${k}" data-act="who" data-v="${k}" aria-pressed="${ui.who === k}">${esc(l)}</button>`).join("")}</div>`;
views.tasks = () => {
  if (ui.when === "archive") return archived();
  const nav = forYou() + `<div class="bar">${subnav("when", [["now", "Today"], ["next", "Upcoming"], ["done", "Done"]], ui.when)}<button class="btn lib" data-act="library">${icon("book")}Library</button></div>`;
  if (!tasksReady()) return nav + `<p class="center">Fetching your chores…</p>`;
  if (ui.when === "next") return nav + whoFilter() + upcoming();
  if (ui.when === "done") return nav + whoFilter() + finished() + `<div class="row"><button class="btn" data-act="when" data-v="archive">Open the archive</button></div>`;
  const now = new Date(), eod = addDays(startOfDay(now), 1), list = openTasks().filter(t => !t.paused && t.dueAt && t.dueAt < eod);
  const done = S.tasks.filter(t => t.done && t.doneAt >= startOfDay(now)).sort((a, b) => b.doneAt - a.doneAt);
  return views.recapCard() + nav + `<div class="lanes">${[S.me, "both", other(), "anyone"].map(k => lane(k, list)).join("")}</div>` +
    (done.length ? `<section class="grp"><h3>Finished today</h3>${done.map(t => card(t)).join("")}</section>` : "");
};

/* ---------- Task sheet ---------- */
function detail(id) {
  const t = S.tasks.find(x => x.id === id); if (!t) return null;
  const st = steps(t), asked = t.handoff?.status === "asked", c = t.contactId && byId("contacts", t.contactId), pet = t.petId && byId("pets", t.petId);
  const b = (act, label, cls = "") => `<button class="btn ${cls}" data-act="${act}" data-id="${id}">${label}</button>`;
  const prev = previous(t);
  return sheetHead(esc(t.title)) + `<p class="m">${pill(t.done && t.doneBy ? t.doneBy : t.assignee)}<span>${t.done ? `Done ${t.doneAt ? fmtDue(t.doneAt) : ""}` : t.paused ? "Paused" : t.dueAt ? fmtDue(t.dueAt) : "No date"}</span>${repeats(t) ? `<span>${icon("repeat")}${esc(repeatText(t))}</span>` : ""}${t.priority !== "med" ? `<span>${PRI[t.priority]} priority</span>` : ""}${pet ? `<span>${icon("pets")}${esc(pet.name)}</span>` : ""}</p>
    ${t.area !== "chore" ? `<p class="hint">${prev ? `Previously done on ${fmtDate(prev.doneAt)}` : "No earlier date recorded"}</p>` : ""}${t.homeAssignee && !t.done ? `<p class="hint">Just this once. Next time it goes back to ${esc(nameOf(t.homeAssignee))}.</p>` : ""}${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ""}
    ${st.length ? `<ul class="steps">${st.map(s => `<li><button data-act="tick" data-id="${id}" data-v="${s.id}" aria-pressed="${!!s.d}"><i>${icon("check")}</i><span>${esc(s.t)}</span></button></li>`).join("")}</ul>` : ""}
    ${c ? contactLine(c) : ""}${isBoth(t) && !t.done ? `<p class="both-note">${partsText(t)}.</p>` : ""}
    ${t.done ? (did(t, other()) ? `<div class="f">Say thanks</div>${thanksRow(t)}` : "") : asked ? (t.handoff.from === S.me ? `<div class="ask slim"><p>Waiting for ${esc(nameOf(t.handoff.to))} to answer.</p>${b("unask", "Cancel")}</div>` : `<div class="row">${b("decline", "Can't this time")}${b("accept", "I'll take it", "prim")}</div>`)
      : isBoth(t) ? "" : `<div class="row">${t.assignee === S.me ? b("ask", `${icon("swap")}Ask ${esc(nameOf(other()))} to take it`) : b("take", `${icon("swap")}I'll take it`)}</div>`}
    <div class="row">${b("finish", t.done ? "Mark not done" : !isBoth(t) ? "Mark done" : myPart(t) ? (theirPart(t) ? "Finish it" : "Undo my part") : "Mark my part done", "prim")}${t.done ? "" : b("snooze", `${icon("clock")}Snooze`)}${b("edit", "Edit")}</div>
    <div class="links">${repeats(t) && !t.done ? b("skip", "Skip this time") + b("pause", t.paused ? "Resume" : "Pause") : ""}${b("tolib", "Save to library")}${b("deltask", "Delete")}</div>
    <p class="hint">Last edited by ${esc(t.updatedByName || "?")}, ${ago(t.updatedAt)}</p>`;
}
export const contactLine = c => { const tel = (c.phone || "").replace(/[^\d+]/g, ""), wa = tel.replace(/^\+/, "").replace(/^0/, ""); return `<div class="contact"><div><b>${esc(c.name)}</b><span>${esc(c.role)}${c.phone ? ` ${esc(c.phone)}` : ""}</span></div>${tel ? `<a class="icon" href="tel:${tel}" aria-label="Call ${esc(c.name)}">${icon("phone")}</a><a class="icon" href="https://wa.me/${wa.length === 10 ? "91" + wa : wa}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(c.name)}">${icon("chat")}</a>` : ""}</div>`; };

/* ---------- Task form (also used for maintenance, pet care and library entries) ---------- */
const kindOf = r => r === "weekdays" || r === "after" || r === "none" ? r : "every";
const stepRow = (id = "", text = "") => `<div class="steprow"><input type="text" name="step" data-id="${id}" maxlength="120" value="${esc(text)}" aria-label="Step" placeholder="Add a step"><button type="button" class="icon" data-act="rmstep" aria-label="Remove step">${icon("x")}</button></div>`;
export function taskForm(preset = {}, id = "", lib = "") {
  const t = { title: "", notes: "", assignee: S.me, dueAt: evening(new Date()), recurrence: "none", recEvery: 1, recUnit: "day", recDays: [], priority: "med", notificationWorthy: false, area: "chore", kind: null, petId: null, contactId: null, checklist: {}, ...preset };
  const unit = t.recurrence === "after" ? t.recUnit : { weekly: "week", monthly: "month" }[t.recurrence] || "day", k = kindOf(t.recurrence);
  const units = v => options([["day", "days"], ["week", "weeks"], ["month", "months"]], v), pet = t.area === "pet", head = lib ? (id ? "Edit library chore" : "New library chore") : id ? "Edit task" : pet ? "Schedule pet care" : t.area === "home" ? "Schedule maintenance" : "New task";
  openSheet(`<form id="task" data-id="${id}" data-lib="${lib}" data-area="${t.area}" data-kind="${t.kind || ""}">${sheetHead(head)}
    ${pet && !lib ? field("tf-pet", "Pet", `<select id="tf-pet" name="petId">${options(S.pets.map(p => [p.id, p.name]), t.petId)}</select>`) : ""}
    ${field("tf-title", pet ? "What" : "What needs doing?", `<input id="tf-title" name="title" type="text" maxlength="200" required value="${esc(t.title)}">`)}
    <div class="f">Who</div>${whoSeg(t.assignee)}
    ${lib ? "" : `${field("tf-due", "Due", `<input id="tf-due" name="due" type="datetime-local" value="${t.dueAt ? toInput(t.dueAt) : ""}">`)}
    <div class="chips tight">${[["0", "Today"], ["1", "Tomorrow"], ["sat", "Saturday"], ["", "No date"]].map(([v, l]) => `<button type="button" class="chip" data-act="due" data-v="${v}">${l}</button>`).join("")}</div>`}
    ${field("tf-rep", "Repeats", `<select id="tf-rep" name="rep" data-change="rep">${options([["none", "Doesn't repeat"], ["every", "On a schedule"], ["weekdays", "On certain weekdays"], ["after", "Some time after it's done"]], k)}</select>`)}
    <div class="rep" data-for="every" ${k === "every" ? "" : "hidden"}><span>Every</span><input type="number" name="every" min="1" max="365" value="${t.recEvery}" aria-label="How many"><select name="unit" aria-label="Unit">${units(unit)}</select></div>
    <div class="rep days" data-for="weekdays" ${k === "weekdays" ? "" : "hidden"}>${[[1, "M"], [2, "T"], [3, "W"], [4, "T"], [5, "F"], [6, "S"], [0, "S"]].map(([d, l]) => `<label><input type="checkbox" name="day" value="${d}" ${t.recDays.includes(d) ? "checked" : ""} aria-label="${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}"><span>${l}</span></label>`).join("")}</div>
    <div class="rep" data-for="after" ${k === "after" ? "" : "hidden"}><input type="number" name="after" min="1" max="730" value="${t.recEvery}" aria-label="How many"><select name="afterUnit" aria-label="Unit">${units(unit)}</select><span>after it's last done</span></div>
    ${!id && !lib && t.area !== "chore" ? `<div class="rep" data-for="after" ${k === "after" ? "" : "hidden"}><label for="tf-last">Last done</label><input id="tf-last" name="last" type="date" max="${dkey(new Date())}" data-change="last"></div>` : ""}
    <div class="f">Checklist</div><div id="steps">${steps(t).map(s => stepRow(s.id, s.t)).join("")}${stepRow()}</div>
    ${field("tf-notes", "Notes", `<textarea id="tf-notes" name="notes" maxlength="2000" rows="2">${esc(t.notes)}</textarea>`)}
    <div class="f">Priority</div>${seg("priority", [["low", "Low"], ["med", "Medium"], ["high", "High"]], t.priority, "Priority")}
    ${t.area !== "chore" && !lib && S.contacts.length ? field("tf-contact", "Contact", `<select id="tf-contact" name="contactId">${options([["", "None"], ...S.contacts.map(c => [c.id, `${c.name} (${c.role})`])], t.contactId)}</select>`) : ""}
    <label class="sw"><input type="checkbox" name="notify" ${t.notificationWorthy ? "checked" : ""}> Alert us about this task</label>
    <p class="err" role="alert"></p><div class="row"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn prim">${lib ? "Save to library" : id ? "Save changes" : "Add task"}</button></div></form>`);
  if (!id && !t.title) $("#tf-title").focus();
}
function readForm(f) {
  const d = new FormData(f), rep = d.get("rep"), unit = rep === "after" ? d.get("afterUnit") : d.get("unit"), due = d.get("due") ? new Date(d.get("due")) : null;
  const n = Math.max(1, Math.min(730, parseInt(d.get(rep === "after" ? "after" : "every"), 10) || 1));
  const recDays = rep === "weekdays" ? d.getAll("day").map(Number) : [];
  const out = { title: d.get("title").trim(), notes: d.get("notes").trim(), assignee: d.get("assignee"), priority: d.get("priority"), notificationWorthy: d.get("notify") === "on",
    recurrence: rep === "every" ? { day: "daily", week: "weekly", month: "monthly" }[unit] : rep, recEvery: rep === "every" || rep === "after" ? n : 1, recUnit: rep === "after" ? unit : "day", recDays };
  const dueAt = due && rep === "weekdays" ? firstOn(recDays, due) : due;
  const rows = [...f.querySelectorAll("[name=step]")].map(e => ({ id: e.dataset.id, t: e.value.trim() })).filter(s => s.t).slice(0, 30);
  return { out, dueAt, rows, last: d.get("last"), petId: d.get("petId"), contactId: d.get("contactId") };
}
const sid = () => "s" + Math.random().toString(36).slice(2, 9);
const toChecklist = texts => Object.fromEntries(texts.map((t, o) => [sid(), { t, d: false, o }]));
export function newTask(data) { // every new task goes through here so all fields exist
  return { title: "", notes: "", assignee: "anyone", dueAt: null, recurrence: "none", recEvery: 1, recUnit: "day", recDays: [], recDom: null, priority: "med", notificationWorthy: false, area: "chore", kind: null, petId: null, contactId: null,
    checklist: {}, handoff: null, homeAssignee: null, paused: false, done: false, doneAt: null, doneBy: null, thanks: {}, spawned: false, series: null, seq: 0, nextId: null, act: "added", ...(data.assignee === "both" ? { parts: {} } : {}), ...data };
}
export const pastDay = k => new Date(Math.min(at(new Date(k + "T00:00"), 12), Date.now()));
const same = (a, b) => (a instanceof Date ? +a : JSON.stringify(a ?? null)) === (b instanceof Date ? +b : JSON.stringify(b ?? null));
forms.task = f => {
  const { out, dueAt, rows, last, petId, contactId } = readForm(f), { id, lib, area, kind } = f.dataset, err = m => { $(".err", f).textContent = m; };
  if (!out.title) return err("Give it a name first.");
  if (out.recurrence === "weekdays" && !out.recDays.length) return err("Pick at least one weekday.");
  if (!lib && out.recurrence !== "none" && !dueAt) return err("Repeating tasks need a due date.");
  if (lib) {
    const data = { ...out, area, kind: kind || null, steps: rows.map(r => r.t) };
    id ? patch("library", id, data) : add("library", data); toast("Saved to library"); return libraryAt(true);
  }
  const extra = { dueAt, recDom: out.recurrence === "monthly" ? dueAt.getDate() : null, ...(petId ? { petId } : {}), ...(contactId != null ? { contactId: contactId || null } : {}) };
  if (id) { // send only what changed, so a step the other person ticks meanwhile is never overwritten
    const old = S.tasks.find(t => t.id === id); closeSheet(); if (!old) return toast("That task was deleted.");
    const next = { ...out, ...extra }, diff = {};
    if (paced(old) && next.recurrence === old.recurrence && same(next.dueAt, old.dueAt)) { next.recDays = old.recDays; next.recDom = old.recDom; } // a snoozed task keeps its rhythm
    Object.keys(next).forEach(k => { if (!same(next[k], old[k])) diff[k] = next[k]; });
    if (diff.assignee) Object.assign(diff, { handoff: null, homeAssignee: null }, diff.assignee === "both" || isBoth(old) ? { parts: {} } : {});
    rows.forEach((r, o) => { const was = old.checklist[r.id]; if (!was) diff[`checklist.${sid()}`] = { t: r.t, d: false, o }; else { if (was.t !== r.t) diff[`checklist.${r.id}.t`] = r.t; if (was.o !== o) diff[`checklist.${r.id}.o`] = o; } });
    Object.keys(old.checklist).forEach(k => { if (!rows.some(r => r.id === k)) diff[`checklist.${k}`] = deleteField(); });
    if (Object.keys(diff).length) patch("tasks", id, { ...diff, act: "edited" }); return;
  }
  const base = { ...out, ...extra, area, kind: kind || null, checklist: toChecklist(rows.map(r => r.t)) }, ops = [["put", "tasks", newId("tasks"), newTask(base)]];
  if (last && out.recurrence === "after") ops.push(["put", "tasks", newId("tasks"), newTask({ ...base, recurrence: "none", notificationWorthy: false, checklist: {}, done: true, doneAt: pastDay(last), dueAt: null, act: "logged" })]);
  batch(ops); closeSheet(); if (out.assignee !== S.me) toast(out.assignee === "both" ? "Added for both of you" : out.assignee === "anyone" ? "Added for whoever's free" : `Added for ${nameOf(out.assignee)}`);
};
changes.rep = e => e.form.querySelectorAll("[data-for]").forEach(x => { x.hidden = x.dataset.for !== e.value; });
changes.last = e => { if (!e.value) return; const f = e.form, d = addUnits(evening(new Date(e.value + "T00:00")), +f.after.value || 1, f.afterUnit.value); f.due.value = toInput(d < new Date() ? evening(new Date()) : d); };
actions.rmstep = el => { const box = $("#steps"); el.closest(".steprow").remove(); if (!box.children.length) box.insertAdjacentHTML("beforeend", stepRow()); };
document.addEventListener("input", e => { if (e.target.name === "step" && e.target.value && !e.target.closest(".steprow").nextElementSibling && $("#steps").children.length < 30) $("#steps").insertAdjacentHTML("beforeend", stepRow()); });
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.name === "step") { e.preventDefault(); e.target.closest(".steprow").nextElementSibling?.querySelector("input").focus(); } });
actions.due = el => { const v = el.dataset.v, now = new Date(), d = v === "" ? null : v === "sat" ? addDays(now, (6 - now.getDay() + 7) % 7) : addDays(now, +v); $("#tf-due").value = d ? toInput(evening(d)) : ""; };

/* ---------- Doing things to a task ---------- */
const get = el => S.tasks.find(t => t.id === el.dataset.id);
export function toggle(t, extra = {}) {
  if (isBoth(t) && !willFinish(t) && !t.done) { // only my half changes
    const on = !myPart(t); toast(on ? `Your part is done. Waiting for ${nameOf(other())}` : "Your part is open again");
    return patch("tasks", t.id, { [`parts.${S.me}`]: on ? true : deleteField(), act: on ? "part" : "ticked", ...extra }, "update that task");
  }
  const done = !t.done, ops = [];
  const p = { done, doneAt: done ? serverTimestamp() : null, doneBy: done ? (isBoth(t) ? "both" : S.me) : null, act: done ? "finished" : "reopened", handoff: null, thanks: {}, ...(isBoth(t) ? { parts: done ? { a: true, b: true } : {} } : {}), ...extra };
  if (done && repeats(t) && !t.spawned) {
    // The next one has a predictable id, so two phones finishing the same chore can't create it twice.
    const root = t.series || t.id, seq = (t.seq || 0) + 1, nid = `${root}_${seq}`;
    Object.assign(p, { spawned: true, nextId: nid });
    ops.push(["put", "tasks", nid, newTask({ title: t.title, notes: t.notes, assignee: t.homeAssignee || t.assignee, dueAt: nextTurn(t, false), recurrence: t.recurrence, recEvery: t.recEvery, recUnit: t.recUnit, recDays: plainDays(t), recDom: t.recDom,
      priority: t.priority, notificationWorthy: t.notificationWorthy, area: t.area, kind: t.kind, petId: t.petId, contactId: t.contactId, checklist: Object.fromEntries(Object.entries(t.checklist).map(([k, s]) => [k, { ...s, d: false }])), series: root, seq, act: "repeated" })]);
  }
  if (!done && t.nextId) { const n = S.tasks.find(x => x.id === t.nextId); if (n && !n.done) { ops.push(["del", "tasks", n.id]); Object.assign(p, { spawned: false, nextId: null }); } }
  batch([["patch", "tasks", t.id, p], ...ops], "update that task");
}
actions.toggle = async el => {
  const t = get(el), c = el.closest(".card"); if (!t || c?.classList.contains("leaving")) return;
  el.classList.toggle("on", !(t.done || myPart(t))); el.classList.add("pop");
  if (!reduced && c && (t.done || willFinish(t))) { c.classList.add("leaving"); await new Promise(r => setTimeout(r, 240)); }
  toggle(t);
};
actions.finish = el => { const t = get(el); if (t) { closeSheet(); toggle(t); } };
actions.task = el => { const id = el.dataset.id; openSheet(() => detail(id)); };
actions.new = el => taskForm(el.dataset.v ? { assignee: el.dataset.v } : {});
actions.edit = el => { const t = get(el); if (t) taskForm(t, t.id); };
actions.tick = el => { const t = get(el), s = t?.checklist[el.dataset.v]; if (s) patch("tasks", t.id, { [`checklist.${el.dataset.v}.d`]: !s.d, act: "ticked" }); };
actions.skip = el => { const t = get(el); if (!t) return; const d = nextTurn(t, true); patch("tasks", t.id, { dueAt: d, recDays: plainDays(t), act: "skipped", ...(isBoth(t) ? { parts: {} } : {}) }); closeSheet(); toast(`Skipped. Next: ${fmtDue(d)}`); };
actions.snooze = el => { const t = get(el); if (!t) return; const d = snoozeDates(t.dueAt);
  openSheet(`${sheetHead("Snooze")}<p class="notes">${esc(t.title)}</p><div class="snoozes">${[["day", "By a day"], ["week", "By a week"], ["sat", "To next Saturday"], ["sun", "To next Sunday"]].map(([k, l]) => `<button class="btn" data-act="snoozeto" data-id="${t.id}" data-v="${k}"><b>${l}</b><span>${fmtDue(d[k])}</span></button>`).join("")}</div>${paced(t) ? `<p class="hint">Moves this turn only. After that it goes back to its usual days.</p>` : ""}`); };
actions.snoozeto = el => { const t = get(el); if (!t) return closeSheet(); const d = snoozeDates(t.dueAt)[el.dataset.v]; moveTo(t, d); closeSheet(); toast(`Snoozed to ${fmtDue(d)}`); };
actions.pause = el => { const t = get(el); if (!t) return; const p = { paused: !t.paused, act: t.paused ? "resumed" : "paused" }; if (t.paused && t.dueAt && t.dueAt < new Date()) Object.assign(p, { dueAt: nextTurn(t, true), recDays: plainDays(t) }); patch("tasks", t.id, p); closeSheet(); toast(t.paused ? "Back on" : "Paused. Find it under Upcoming."); };
actions.deltask = el => { const t = get(el); if (t && confirm(`Delete “${t.title}” for both of you?`)) { closeSheet(); remove("tasks", t.id); } };
actions.when = el => { ui.when = el.dataset.v; ui.when === "archive" ? loadArchive(archiveCut()) : closeArchive(); render(); window.scrollTo(0, 0); };
actions.morearchive = () => { loadArchive(archiveCut(), S.archive.n + 60); render(); };
actions.who = el => { ui.who = el.dataset.v; render(); };
actions.thank = el => { const t = get(el), v = el.dataset.v; if (t) patch("tasks", t.id, { [`thanks.${S.me}`]: t.thanks?.[S.me] === v ? deleteField() : v, act: "thanked" }); };
actions.seen = el => { seen.add("tk_dismiss", el.dataset.id); render(); };

/* If both tick at the same moment (or offline), neither phone saw the other's tick. The last one to write finishes the task. */
const closing = new Set();
export function settleBoth() {
  S.tasks.filter(t => isBoth(t) && !t.done && !t.pending && t.parts?.a && t.parts?.b && t.updatedBy === S.user.uid && !closing.has(t.id)).forEach(t => { closing.add(t.id); toggle(t); });
}

/* Hand-offs. For a repeating chore a hand-off covers this one time; homeAssignee remembers whose it usually is. */
actions.ask = el => { const t = get(el); if (!t) return; const p = nameOf(other());
  openSheet(`<form id="ask" data-id="${t.id}">${sheetHead(`Ask ${esc(p)} to take it`)}<p class="notes">${esc(t.title)}${t.dueAt ? `, ${fmtDue(t.dueAt)}` : ""}</p>${field("ask-note", "Add a note (optional)", `<input id="ask-note" name="note" type="text" maxlength="200" placeholder="Stuck in a late meeting">`)}
    <label class="sw"><input type="checkbox" name="notify" ${t.notificationWorthy ? "checked" : ""}> Alert us about this task</label>${repeats(t) ? `<p class="hint">Covers this time only. The next one comes back to you.</p>` : ""}<div class="row"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn prim">Ask ${esc(p)}</button></div></form>`); };
forms.ask = f => { const d = new FormData(f); patch("tasks", f.dataset.id, { handoff: { from: S.me, to: other(), note: d.get("note").trim(), status: "asked" }, notificationWorthy: d.get("notify") === "on", act: "asked" }); closeSheet(); toast(`Asked ${nameOf(other())}`); };
const takeIt = t => { const usual = t.homeAssignee || t.assignee; patch("tasks", t.id, { assignee: S.me, homeAssignee: repeats(t) && usual !== S.me ? usual : null, handoff: null, act: "took" }); toast("It's yours. Thank you!"); };
actions.take = actions.accept = el => { const t = get(el); if (t) takeIt(t); };
actions.decline = el => { const t = get(el); if (t?.handoff) patch("tasks", t.id, { "handoff.status": "declined", act: "declined" }); };
actions.unask = el => { const t = get(el); if (t) patch("tasks", t.id, { handoff: null, act: "ticked" }); };

/* ---------- Chore library ---------- */
const libAll = () => [...S.library.map(l => ({ ...l, own: true })), ...LIBRARY.map((l, i) => ({ id: "std" + i, notes: "", priority: "med", recurrence: "none", recEvery: 1, recUnit: "day", recDays: [], notificationWorthy: false, area: "chore", kind: null, steps: [], ...l }))];
function libList() {
  const q = ui.libQ.toLowerCase(), hit = libAll().filter(l => l.area !== "pet" && (!q || l.title.toLowerCase().includes(q)));
  const row = l => `<div class="libr"><button class="open" data-act="libuse" data-id="${l.id}"><span class="t">${esc(l.title)}</span><span class="m">${[repeatText(l), l.steps.length ? `${l.steps.length} steps` : ""].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("") || "<span>One time</span>"}</span></button>
    ${l.own ? `<button class="icon" data-act="libedit" data-id="${l.id}" aria-label="Edit ${esc(l.title)}">${icon("gear")}</button><button class="icon" data-act="libdel" data-id="${l.id}" aria-label="Remove ${esc(l.title)} from library">${icon("x")}</button>` : ""}<button class="icon add" data-act="libadd" data-id="${l.id}" aria-label="Add ${esc(l.title)} for today">${icon("plus")}</button></div>`;
  const groups = [["Your chores", hit.filter(l => l.own)], ...[...new Set(LIBRARY.map(l => l.group))].map(g => [g, hit.filter(l => !l.own && l.group === g)])].filter(g => g[1].length);
  return groups.map(([g, l]) => `<h3>${g}</h3>${l.map(row).join("")}`).join("") || `<p class="none">No chore called “${esc(ui.libQ)}” yet.</p>`;
}
const libSheet = () => sheetHead("Chore library") + `<p class="hint">Tap + to add a chore for today, or its name to set the details first.</p><div class="f">Add for</div><div class="chips tight" role="group" aria-label="Add for">${["a", "b", "both", "anyone"].map(k => `<button class="chip ${k}" data-act="libwho" data-v="${k}" aria-pressed="${ui.libWho === k}">${esc(nameOf(k))}</button>`).join("")}</div>
  <input id="libq" type="search" placeholder="Search chores" aria-label="Search chores" value="${esc(ui.libQ)}"><div id="liblist">${libList()}</div><div class="row"><button class="btn" data-act="libnew">Create a library chore</button></div>`;
const libraryAt = keep => { if (!keep) ui.libQ = ""; openSheet(libSheet); };
actions.library = () => libraryAt();
actions.libwho = el => { ui.libWho = el.dataset.v; render(); };
document.addEventListener("input", e => { if (e.target.id === "libq") { ui.libQ = e.target.value; $("#liblist").innerHTML = libList(); } });
const lib = el => libAll().find(l => l.id === el.dataset.id);
const fromLib = l => ({ title: l.title, notes: l.notes, priority: l.priority, notificationWorthy: l.notificationWorthy, recurrence: l.recurrence, recEvery: l.recEvery, recUnit: l.recUnit, recDays: l.recDays, area: l.area, kind: l.kind || null, assignee: ui.libWho, checklist: toChecklist(l.steps) });
actions.libadd = el => { const l = lib(el); if (!l) return; let d = evening(new Date()); if (l.recurrence === "weekdays") d = firstOn(l.recDays, d);
  add("tasks", newTask({ ...fromLib(l), dueAt: d, recDom: l.recurrence === "monthly" ? d.getDate() : null })); toast(`Added “${l.title}” for ${ui.libWho === "both" ? "both of you" : ui.libWho === "anyone" ? "whoever's free" : nameOf(ui.libWho)}, ${fmtDue(d)}`); };
actions.libuse = el => { const l = lib(el); if (l) taskForm(fromLib(l)); };
actions.libnew = () => taskForm({ assignee: "anyone" }, "", "1");
actions.libedit = el => { const l = lib(el); if (l) taskForm({ ...l, checklist: toChecklist(l.steps) }, l.id, "1"); };
actions.libdel = el => { const l = lib(el); if (l && confirm(`Remove “${l.title}” from the library?`)) remove("library", l.id); };
actions.tolib = el => { const t = get(el); if (!t) return; const old = S.library.find(l => l.title.toLowerCase() === t.title.toLowerCase());
  put("library", old?.id || newId("library"), { title: t.title, notes: t.notes, assignee: t.assignee, priority: t.priority, notificationWorthy: t.notificationWorthy, recurrence: t.recurrence, recEvery: t.recEvery, recUnit: t.recUnit, recDays: plainDays(t), area: t.area === "pet" ? "chore" : t.area, kind: null, steps: steps(t).map(s => s.t) }); toast("Saved to library"); };
