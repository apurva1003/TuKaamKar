/* Settings tab. Colours and alerts belong to your account; everything under "For both of you" is shared. */
import { S, saveSettings, auth, signOut, nameOf } from "./store.js";
import { $, esc, icon, views, actions, forms, changes, options, field, seg, toast, render } from "./ui.js";
import { setting, save } from "./household.js";
import { canNotify, notifyOn, show } from "./alerts.js";

/* ---- Colours ---- */
const THEMES = [["pastel", "Pastel"], ["ocean", "Ocean"], ["garden", "Garden"], ["sunset", "Sunset"], ["berry", "Berry"], ["slate", "Slate"]], BRIGHT = [["neon", "Neon"], ["tropical", "Tropical"], ["candy", "Candy"], ["festival", "Festival"], ["citrus", "Citrus"], ["lagoon", "Lagoon"]];
const swatch = ([k, l]) => `<button class="theme" data-act="theme" data-v="${k}" data-theme="${k}" data-mode="${document.documentElement.dataset.mode}" aria-pressed="${(S.settings.theme || "pastel") === k}"><i><b></b><b></b><b></b></i>${l}</button>`;
const sysDark = matchMedia("(prefers-color-scheme: dark)");
export function applyTheme(now = false) {
  if (!now && !S.ready.user) return; // keep the colours saved on this phone until your settings arrive
  const { theme = "pastel", mode = "system" } = S.settings, r = document.documentElement, m = mode === "light" || mode === "dark" ? mode : sysDark.matches ? "dark" : "light";
  if (r.dataset.theme === theme && r.dataset.mode === m && r._saved === mode) return;
  r.dataset.theme = theme; r.dataset.mode = m; r._saved = mode;
  try { localStorage.tk_theme = JSON.stringify({ theme, mode }); } catch {}
  $("#tint").content = getComputedStyle(r).getPropertyValue("--bg").trim();
}
sysDark.addEventListener("change", () => { if (S.user) applyTheme(); });
actions.theme = el => { S.settings.theme = el.dataset.v; applyTheme(true); saveSettings(); render(); };
changes.mode = e => { S.settings.mode = e.value; applyTheme(true); saveSettings(); };

/* ---- Lists with add and remove ---- */
const LISTS = { stores: { title: "Stores", hint: "Tag shopping items with where you buy them.", ph: "Add a store", max: 40 }, sections: { title: "Shopping sections", hint: "How the shopping list is grouped.", ph: "Add a section", max: 40 } };
const listCard = k => { const l = LISTS[k]; return `<section class="set"><h2>${l.title}</h2><p class="hint">${l.hint}</p><div class="tags">${setting(k).map(v => v === "Other" ? `<span class="tag fix">Other</span>` : `<span class="tag">${esc(v)}<button class="icon" data-act="unlist" data-id="${k}" data-v="${esc(v)}" aria-label="Remove ${esc(v)}">${icon("x")}</button></span>`).join("")}</div>
  <form id="add-${k}" class="addbar"><input id="in-${k}" name="v" type="text" maxlength="40" autocomplete="off" aria-label="${l.ph}" placeholder="${l.ph}"><button class="btn prim">Add</button></form></section>`; };
Object.keys(LISTS).forEach(k => { forms["add-" + k] = f => {
  const v = f.v.value.trim().replace(/\s+/g, " "), list = setting(k); if (!v) return;
  if (list.some(x => x.toLowerCase() === v.toLowerCase())) return toast(`${v} is already there`); if (list.length >= LISTS[k].max) return toast("That list is full. Remove one first.");
  f.v.value = ""; save({ [k]: k === "sections" ? [...list.filter(x => x !== "Other"), v, "Other"] : [...list, v] });
}; });
actions.unlist = el => { const { id, v } = el.dataset, used = S.shopping.filter(i => !i.got && i[id === "stores" ? "store" : "section"] === v).length;
  if (used && !confirm(`${used} item${used > 1 ? "s" : ""} on the list still use${used > 1 ? "" : "s"} “${v}”. Remove it from the choices anyway?`)) return; save({ [id]: setting(id).filter(x => x !== v) }); };
actions.uncare = el => { const c = setting("care").find(x => x.id === el.dataset.id); if (c && confirm(`Remove “${c.name}” from the pet care list? Tasks already scheduled or done are kept.`)) save({ care: setting("care").filter(x => x.id !== c.id) }); };
const often = c => c.every ? `every ${c.every > 1 ? `${c.every} ${c.unit}s` : c.unit}` : "";

/* ---- Archive and due time ---- */
changes.archive = e => { const n = Math.round(+e.value); if (!(n >= 1 && n <= 365)) { e.value = setting("archiveDays"); return toast("Choose between 1 and 365 days."); } e.value = n; save({ archiveDays: n }); toast(`Finished tasks now archive after ${n} day${n > 1 ? "s" : ""}`); };
changes.duetime = e => { if (/^\d\d:\d\d$/.test(e.value)) save({ dueTime: e.value }); else e.value = setting("dueTime"); };

views.settings = () => {
  const perm = canNotify() ? Notification.permission : "unsupported", ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone, { mode = "system", leadMinutes } = S.settings;
  return `<h3>For both of you</h3><div class="cols">${listCard("stores")}${listCard("sections")}
    <section class="set"><h2>Pet care tasks</h2><p class="hint">The list shown for each pet.</p><div class="tags">${setting("care").map(c => `<span class="tag">${esc(c.name)}${c.every ? `, ${often(c)}` : ""}<button class="icon" data-act="uncare" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">${icon("x")}</button></span>`).join("")}</div><button class="btn" data-act="caretype">Add a care task</button></section>
    <section class="set"><h2>Archive</h2><p class="hint">Older finished tasks move out of Done and into the archive. Nothing is deleted.</p><div class="inl"><label for="arch">Archive after</label><input id="arch" type="number" inputmode="numeric" min="1" max="365" value="${setting("archiveDays")}" data-change="archive"><span>days</span></div></section>
    <section class="set"><h2>Usual due time</h2><p class="hint">Used when you add a task without picking a time.</p><input id="duet" type="time" aria-label="Usual due time" value="${setting("dueTime")}" data-change="duetime"></section></div>
    <h3>Just for you</h3><div class="cols"><section class="set"><h2>Colour theme</h2><p class="hint">Each theme shows ${esc(nameOf("a"))}, ${esc(nameOf("b"))} and Anyone in their own colours.</p><div class="f">Soft</div><div class="themes">${THEMES.map(swatch).join("")}</div><div class="f">Bright</div><div class="themes">${BRIGHT.map(swatch).join("")}</div><p class="hint">Bright themes stand out most in dark mode.</p>
      <div class="f">Light or dark</div><div data-change="mode">${seg("mode", [["system", "Match phone"], ["light", "Light"], ["dark", "Dark"]], mode, "Light or dark")}</div></section>
    <section class="set"><h2>Alerts</h2><p class="hint">Only tasks with “Alert us about this task” switched on alert you, and only while the app is open or recently used.</p>${perm === "default" ? `<button class="btn prim" data-act="allow">Enable notifications</button>` : ""}
      ${perm === "denied" ? `<p class="err">Notifications are blocked. Allow them for this site in your browser or phone settings.</p>` : ""}${perm === "unsupported" ? `<p class="err">${ios ? "On iPhone, first add TuKaamKar to your Home Screen (Share, then Add to Home Screen) and open it from there." : "This browser can't show notifications."}</p>` : ""}
      ${perm === "granted" ? `<label class="sw"><input type="checkbox" id="non" data-change="non" ${notifyOn() ? "checked" : ""}> Notifications on this account</label>` : ""}
      ${field("lead", "Remind me before a task is due", `<select id="lead" data-change="lead">${options([[15, "15 minutes"], [60, "1 hour"], [180, "3 hours"]], leadMinutes)}</select>`)}</section>
    <section class="set"><h2>Account</h2><p class="hint">Signed in as ${esc(S.user.email)}</p><button class="btn" data-act="signout">Sign out</button></section></div>`;
};
changes.non = e => { S.settings.notifyEnabled = e.checked; saveSettings(); };
changes.lead = e => { S.settings.leadMinutes = +e.value; saveSettings(); };
actions.signout = () => signOut(auth);
actions.allow = async () => { if (await Notification.requestPermission() === "granted") { S.settings.notifyEnabled = true; saveSettings(); show("Notifications are on", "We'll only ping you for tasks with alerts on.", "hello"); } render(); };
