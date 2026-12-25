/* Shared UI plumbing: icons, bottom sheet, toast, and the render loop. */
import { S, PEOPLE, nameOf } from "./store.js";
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Each screen registers its view, tap actions, form handlers and change handlers here. */
export const views = {}, actions = {}, forms = {}, changes = {};

const P = {
  tasks: '<path d="M4 6.5l1.5 1.5L8 5M4 13l1.5 1.5L8 11.500M4 19.500L5.500 21 8 18M12 6.500h8M12 13h8M12 19.500h8"/>',
  meals: '<path d="M3 12h18a9 9 0 0 1-6 8.500H9A9 9 0 0 1 3 12zM8 8c0-1.500 1.500-1.500 1.500-3M13 8c0-1.500 1.500-1.500 1.500-3"/>',
  shopping: '<path d="M5 8h14l1 13H4zM8.500 11V7a3.500 3.500 0 0 1 7 0v4"/>',
  house: '<path d="M3 11.500L12 4l9 7.500M5.500 10v10.500h13V10M10 20.500v-6h4v6"/>',
  pets: '<path d="M8 17c0-2.500 2-4.500 4-4.500s4 2 4 4.500-2 3-4 3-4-.500-4-3z"/><circle cx="5.500" cy="11.500" r="1.600"/><circle cx="9.500" cy="7" r="1.700"/><circle cx="14.500" cy="7" r="1.700"/><circle cx="18.500" cy="11.500" r="1.600"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/><circle cx="12" cy="12" r="6"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  recap: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4l3 2"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 10h16M8.500 3v4M15.500 3v4M8.500 14h.01M12 14h.01M15.500 14h.01M8.500 17.500h.01M12 17.500h.01"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1.100 5.900-5.300-2.900-5.300 2.900 1.100-5.900-4.300-4.100 5.900-.8z"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  left: '<path d="M14.500 5l-7 7 7 7"/>', right: '<path d="M9.500 5l7 7-7 7"/>',
  swap: '<path d="M4 8.500h14M14 4.500l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>', bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4"/>',
  repeat: '<path d="M5 11a7 7 0 0 1 12.500-3.500L20 10M20 5v5h-5M19 13a7 7 0 0 1-12.500 3.500L4 14M4 19v-5h5"/>',
  phone: '<path d="M6 3.500h3.500l1.500 5-2.500 1.500a12 12 0 0 0 5.500 5.500l1.500-2.500 5 1.500V18a3 3 0 0 1-3 3A15.500 15.500 0 0 1 3 6.500a3 3 0 0 1 3-3z"/>',
  chat: '<path d="M4 5h16v11.500h-9L6.500 20v-3.500H4z"/>', out: '<path d="M6 3v7a2.500 2.500 0 0 0 5 0V3M8.500 3v18M17 21v-7h-2.500V7c0-2.500 1-4 2.500-4z"/>', bike: '<path d="M4 8h10v9H4zM14 11h4l3 3v3h-7"/><circle cx="7.500" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'
};
export const icon = (n, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

export function toast(m, ms = 4000) { const t = $("#toast"); t.textContent = m; t.hidden = false; try { t.hidePopover(); t.showPopover(); } catch {} // above an open sheet
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms); }

/* ---- Form bits ---- */
export const radio = (n, v, label, on, cls = "") => `<label><input type="radio" name="${n}" value="${v}" ${on ? "checked" : ""}><span class="${cls}">${label}</span></label>`;
export const seg = (n, opts, val, label = n) => `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, l, c]) => radio(n, v, l, v === val, c)).join("")}</div>`;
export const whoSeg = (val, n = "assignee") => seg(n, [["a", esc(PEOPLE.a.name), "a"], ["b", esc(PEOPLE.b.name), "b"], ["both", "Both", "both"], ["anyone", "Anyone", "anyone"]], val, "Who");
export const options = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("");
export const field = (id, label, html) => `<label class="f" for="${id}">${label}</label>${html}`;
export const pill = k => `<span class="who ${k}">${esc(nameOf(k))}</span>`;
export const empty = (title, text, btn = "") => `<div class="empty"><h2>${title}</h2><p>${text}</p>${btn}</div>`;
export const subnav = (act, opts, val) => `<div class="subnav" role="group">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === val}">${l}</button>`).join("")}</div>`;

/* ---- Bottom sheet. Pass a function to keep it live while the other person makes changes. ---- */
let live = null;
export function openSheet(content) {
  live = typeof content === "function" ? content : null;
  const d = $("#sheet"), html = live ? live() : content;
  if (html == null) return closeSheet();
  d.innerHTML = html; d._html = html; if (!d.open) d.showModal(); d.scrollTop = 0;
}
export function closeSheet() { live = null; const d = $("#sheet"); if (d.open) d.close(); d.innerHTML = ""; d._html = null; }
export const sheetHead = t => `<header class="sh"><h2 id="sheet-title">${t}</h2><button type="button" class="icon" data-act="close" aria-label="Close">${icon("x")}</button></header>`;

/* ---- Rendering. Replaces HTML but keeps focus and half-typed text when a live change arrives. ---- */
let composing = false, queued = false, frame = 0;
document.addEventListener("compositionstart", () => composing = true);
document.addEventListener("compositionend", () => { composing = false; if (queued) render(); });
const keyOf = e => e.id ? "#" + CSS.escape(e.id) : e.dataset?.act ? `[data-act="${e.dataset.act}"]` + ["id", "v"].filter(k => e.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(e.dataset[k])}"]`).join("") : null;
export function swap(root, html) {
  if (root._html === html && root.firstChild) return;
  const f = root.contains(document.activeElement) ? document.activeElement : null, key = f && keyOf(f);
  const typed = [...root.querySelectorAll("input[id],textarea[id]")].filter(e => e.value !== e.defaultValue).map(e => [e.id, e.value]), sel = f?.type === "text" ? [f.selectionStart, f.selectionEnd] : null;
  root.innerHTML = html; root._html = html;
  typed.forEach(([id, v]) => { const e = root.querySelector("#" + CSS.escape(id)); if (e) e.value = v; });
  if (key) { const e = root.querySelector(key); e?.focus({ preventScroll: true }); if (e && sel) e.setSelectionRange(...sel); }
}
export const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
export function render() {
  if (!S.user || !$("#view")) return;
  if (composing) { queued = true; return; } queued = false;
  views.shell(); swap($("#view"), views[S.tab]());
  if (live && $("#sheet").open) { const h = live(); if (h == null) closeSheet(); else { const d = $("#sheet"), y = d.scrollTop; swap(d, h); d.scrollTop = y; } }
}
