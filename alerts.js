/* Alerts. HONEST NOTE: there is no server on the free plan, so alerts are made by this page while it is open
   or recently running, and shown through sw.js. A closed app alerts when it is next opened.
   To add real push later: get an FCM token here, store it in users/{uid}, and send from a server. */
import { S } from "./store.js";
import { seen, settleBoth, myPart } from "./tasks.js";
import { fmtDue, DAY } from "./logic.js";
export const canNotify = () => "Notification" in window && "serviceWorker" in navigator;
export const notifyOn = () => canNotify() && S.settings.notifyEnabled && Notification.permission === "granted";
export async function show(title, body, tag) { if (!notifyOn()) return; const r = await navigator.serviceWorker.ready; r.showNotification(title, { body, tag, icon: "icon-192.png", badge: "icon-192.png" }); }
const once = k => { if (seen.get("tk_seen").includes(k)) return false; seen.add("tk_seen", k); return true; };
let firstLoad = true;
export const resetNotice = () => { firstLoad = true; };
const SAY = { added: "added a task", edited: "changed a task", finished: "finished a task", snoozed: "snoozed a task", part: "did their part. Your turn", reopened: "reopened a task", asked: "asks: can you take this one?", took: "took a task", declined: "can't take this one", thanked: "thanked you" };
export function notice(before, now) { // the OTHER person did something to a task with alerts on
  settleBoth();
  if (firstLoad) { firstLoad = false; tick(); return; }
  const old = new Map(before.map(t => [t.id, t]));
  now.forEach(t => { const o = old.get(t.id), say = SAY[t.act || "edited"];
    if (!t.notificationWorthy || t.pending || t.updatedBy === S.user.uid || !say || !t.updatedAt || (o && +o.updatedAt === +t.updatedAt) || Date.now() - t.updatedAt > DAY) return;
    if (once(`chg:${t.id}:${+t.updatedAt}`)) show(`${t.updatedByName} ${say}`, t.title, "chg-" + t.id); });
  tick();
}
export function tick() { // my tasks (or anyone's) that are due soon or overdue
  if (!notifyOn()) return; const now = Date.now(), lead = S.settings.leadMinutes * 6e4;
  S.tasks.filter(t => t.notificationWorthy && !t.done && !t.paused && t.dueAt && (t.assignee === S.me || t.assignee === "anyone" || (t.assignee === "both" && !myPart(t)))).forEach(t => { const due = +t.dueAt;
    if (due <= now) { if (once(`over:${t.id}:${due}`)) show("Overdue", t.title, "over-" + t.id); }
    else if (due - now <= lead && once(`soon:${t.id}:${due}`)) show("Due soon", `${t.title}, ${fmtDue(t.dueAt)}`, "soon-" + t.id); });
}
