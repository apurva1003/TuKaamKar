/* Calendar tab: tasks, house and pet care, meals and repairs by day, week or month. */
import { S, PEOPLE, nameOf, tasksReady } from "./store.js";
import { esc, icon, views, actions, subnav, render } from "./ui.js";
import { WD, dkey, fromKey, addDays, startOfDay, weekStart, evening, nextDue } from "./logic.js";
import { card, repeats, taskForm, anchored } from "./tasks.js";
import { SLOTS } from "./meals.js";
const ui = { mode: "month", day: null, who: "all" };
const day = () => ui.day ? fromKey(ui.day) : startOfDay(new Date());
const go = d => { ui.day = dkey(d); };
const SLOT_HOUR = { breakfast: 8, lunch: 13, dinner: 20 }, SLOT_NAME = Object.fromEntries(SLOTS);
const mine = who => ui.who === "all" || who === ui.who || who === "both";
const clock = d => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/* Everything between two dates, grouped by day. Only the next turn of a repeating task is stored, so later
   turns are worked out here and marked "planned". "After it's done" repeats have no later dates to show. */
function collect(from, to) {
  const days = new Map(), push = (d, e) => { const k = dkey(d); days.set(k, [...(days.get(k) || []), { ...e, at: d }]); }, now = new Date();
  S.tasks.forEach(t => {
    if (t.done) { const who = t.doneBy || t.assignee; if (mine(who) && t.doneAt >= from && t.doneAt < to) push(t.doneAt, { t, who, title: t.title }); return; }
    if (t.paused || !t.dueAt) return;
    if (mine(t.assignee) && t.dueAt >= from && t.dueAt < to) push(t.dueAt, { t, who: t.assignee, title: t.title, late: t.dueAt < now });
    const usual = t.homeAssignee || t.assignee;
    if (!repeats(t) || t.recurrence === "after" || !mine(usual)) return;
    let x = nextDue(anchored(t), t.dueAt > now ? t.dueAt : now, true);
    for (let i = 0; x < to && i < 800; i++) { if (x >= from) push(x, { t, who: usual, title: t.title, planned: true }); x = nextDue({ ...t, recDays: t.recurrence === "weekdays" ? t.recDays : [], dueAt: x }, x, true); }
  });
  S.meals.forEach(m => { const d = fromKey(m.date), home = m.source === "home"; if (d < from || d >= to || (ui.who !== "all" && (!home || !mine(m.cook)))) return;
    d.setHours(SLOT_HOUR[m.slot]); push(d, { m, who: home ? (m.cook === "other" ? "anyone" : m.cook) : "outside", title: home ? m.dish || "Dish to decide" : m.place || (m.source === "order" ? "Order in" : "Eat out") }); });
  if (ui.who === "all") S.repairs.forEach(r => { const d = fromKey(r.date); if (d >= from && d < to) push(d, { r, who: "anyone", title: r.title }); });
  days.forEach(l => l.sort((a, b) => a.at - b.at));
  return days;
}
const tap = e => e.t ? `data-act="task" data-id="${e.t.id}"` : e.m ? `data-act="cell" data-v="${e.m.id}"` : `data-act="repair" data-id="${e.r.id}"`;
const sub = e => e.m ? `${SLOT_NAME[e.m.slot]}${e.m.source === "home" ? `, ${esc(nameOf(e.m.cook))}` : ", outside food"}` : e.r ? "Repair" : `${e.t.done ? "Done, " : e.late ? "Overdue, " : ""}${clock(e.at)}, ${esc(nameOf(e.who))}${e.planned ? ", planned repeat" : ""}`;
const kind = e => e.m ? "meals" : e.r || e.t.area === "home" ? "house" : e.t.area === "pet" ? "pets" : "tasks";
const row = e => `<button class="evr ${e.who} ${e.t?.done ? "fin" : ""} ${e.planned ? "plan" : ""}" ${tap(e)}>${icon(kind(e))}<span class="open"><span class="t">${esc(e.title)}</span><span class="m">${sub(e)}</span></span></button>`;

function agenda(d, list) { // one day in full: real cards for tasks, rows for the rest
  const k = dkey(d), rows = list.filter(e => !e.t || e.planned), cards = list.filter(e => e.t && !e.planned);
  return `<section class="grp agenda"><header><h3>${d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</h3><button class="btn" data-act="caladd" data-v="${k}">${icon("plus")}Add task</button></header>
    ${rows.map(row).join("")}${cards.map(e => card(e.t, { showWho: true })).join("")}${list.length ? "" : `<p class="none">Nothing planned.</p>`}</section>`;
}
function week(d) {
  const s = weekStart(d), all = collect(s, addDays(s, 7)), today = dkey(new Date());
  return [...Array(7)].map((_, i) => { const x = addDays(s, i), k = dkey(x), l = all.get(k) || []; return `<section class="wday"><button class="day ${k === today ? "now" : ""}" data-act="calday" data-v="${k}" aria-label="Open ${x.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}"><b>${WD[x.getDay()]}</b>${x.getDate()}</button><div>${l.map(row).join("") || `<p class="none">Nothing planned</p>`}</div></section>`; }).join("");
}
function month(d) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1), s = weekStart(first), last = new Date(d.getFullYear(), d.getMonth() + 1, 0), n = Math.ceil((Math.round((last - s) / 864e5) + 1) / 7) * 7, all = collect(s, addDays(s, n)), today = dkey(new Date()), pick = dkey(d);
  const cell = i => { const x = addDays(s, i), k = dkey(x), l = all.get(k) || [], jobs = l.filter(e => !e.m), meals = l.filter(e => e.m), shown = jobs.slice(0, 3);
    return `<button class="mday ${x.getMonth() !== d.getMonth() ? "off" : ""} ${k === today ? "now" : ""}" data-act="calpick" data-v="${k}" aria-pressed="${k === pick}" aria-label="${x.toLocaleDateString([], { day: "numeric", month: "long" })}: ${jobs.length} task${jobs.length === 1 ? "" : "s"}, ${meals.length} meal${meals.length === 1 ? "" : "s"}"><b>${x.getDate()}</b><span class="evs">${shown.map(e => `<i class="${e.who} ${e.t?.done ? "fin" : ""}">${esc(e.title)}</i>`).join("")}</span><span class="more">${jobs.length > 3 ? `+${jobs.length - 3}` : ""}${meals.length ? icon("meals") : ""}</span></button>`; };
  return `<div class="month">${[1, 2, 3, 4, 5, 6, 0].map(i => `<b class="wd">${WD[i]}</b>`).join("")}${[...Array(n)].map((_, i) => cell(i)).join("")}</div>${agenda(d, all.get(pick) || [])}`;
}
views.calendar = () => {
  const d = day(), s = weekStart(d), f = x => x.toLocaleDateString([], { day: "numeric", month: "short" }), today = dkey(new Date());
  const title = ui.mode === "day" ? d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }) : ui.mode === "week" ? `${f(s)} to ${f(addDays(s, 6))}` : d.toLocaleDateString([], { month: "long", year: "numeric" });
  const from = ui.mode === "day" ? d : ui.mode === "week" ? s : new Date(d.getFullYear(), d.getMonth(), 1);
  const body = !tasksReady() ? `<p class="center">Fetching your calendar…</p>` : ui.mode === "day" ? agenda(d, collect(d, addDays(d, 1)).get(dkey(d)) || []) : ui.mode === "week" ? week(d) : month(d);
  return `<div class="bar">${subnav("calmode", [["day", "Day"], ["week", "Week"], ["month", "Month"]], ui.mode)}<button class="btn" data-act="caltoday" ${dkey(d) === today ? "disabled" : ""}>Today</button></div>
    <div class="chips" role="group" aria-label="Whose calendar">${[["all", "Everyone"], ["a", PEOPLE.a.name], ["b", PEOPLE.b.name]].map(([k, l]) => `<button class="chip ${k}" data-act="calwho" data-v="${k}" aria-pressed="${ui.who === k}">${esc(l)}</button>`).join("")}</div>
    <div class="wk"><button class="icon" data-act="calmove" data-v="-1" aria-label="Previous ${ui.mode}">${icon("left")}</button><h2>${title}</h2><button class="icon" data-act="calmove" data-v="1" aria-label="Next ${ui.mode}">${icon("right")}</button></div>${body}
    ${from < addDays(startOfDay(new Date()), -35) ? `<p class="hint">Meals go back 5 weeks here and finished chores about 6. Older finished chores are in Tasks, under Done, in the archive.</p>` : ""}`;
};
actions.calmode = el => { ui.mode = el.dataset.v; render(); };
actions.calwho = el => { ui.who = el.dataset.v; render(); };
actions.caltoday = () => { ui.day = null; render(); };
actions.calpick = el => { ui.day = el.dataset.v; render(); };
actions.calday = el => { ui.day = el.dataset.v; ui.mode = "day"; render(); window.scrollTo(0, 0); };
actions.calmove = el => { const d = day(), n = +el.dataset.v, now = new Date();
  if (ui.mode !== "month") go(addDays(d, n * (ui.mode === "week" ? 7 : 1)));
  else { const m = new Date(d.getFullYear(), d.getMonth() + n, 1); go(m.getFullYear() === now.getFullYear() && m.getMonth() === now.getMonth() ? now : m); }
  render(); };
actions.caladd = el => taskForm({ dueAt: evening(fromKey(el.dataset.v)), assignee: ui.who === "all" ? S.me : ui.who });
