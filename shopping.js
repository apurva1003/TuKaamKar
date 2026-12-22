/* Shared shopping list. A bought item stays as one document and powers "quick re-add". */
import { S, byId, patch, remove, batch, newId, serverTimestamp } from "./store.js";
import { $, esc, icon, views, actions, forms, openSheet, closeSheet, sheetHead, options, field, empty, toast, render } from "./ui.js";
import { parseItem, guessSection, SECTIONS } from "./logic.js";
const ui = { store: "" }, STORES = ["Local market", "DMart", "BigBasket", "Blinkit", "Zepto", "Pharmacy"];
const stores = () => [...new Set([...S.shopping.map(i => i.store).filter(Boolean), ...STORES])];
export const pendingItems = () => S.shopping.filter(i => !i.got);
const recent = i => i.got && i.gotAt && Date.now() - i.gotAt < 12 * 36e5;

const row = i => `<div class="item ${i.got ? "got" : ""}"><button class="chk ${i.got ? "on" : ""}" data-act="got" data-id="${i.id}" aria-pressed="${i.got}" aria-label="${i.got ? "Put back on the list" : "Got it"}: ${esc(i.name)}">${icon("check")}</button>
  <button class="open" data-act="item" data-id="${i.id}"><span class="t">${esc(i.name)}</span>${i.qty ? `<b class="qty">${esc(i.qty)}</b>` : ""}${i.store ? `<span class="store">${esc(i.store)}</span>` : ""}</button></div>`;
views.shopping = () => {
  const inUse = [...new Set(pendingItems().map(i => i.store).filter(Boolean))].sort(); if (ui.store && !inUse.includes(ui.store) && !STORES.includes(ui.store)) ui.store = "";
  const list = pendingItems().filter(i => !ui.store || i.store === ui.store || !i.store), again = S.shopping.filter(i => i.got && !recent(i)).sort((a, b) => b.times - a.times || b.gotAt - a.gotAt).slice(0, 14), basket = S.shopping.filter(recent).sort((a, b) => b.gotAt - a.gotAt);
  return `<form id="shopadd" class="addbar"><input id="shopin" name="item" type="text" maxlength="140" autocomplete="off" enterkeyhint="done" placeholder="Milk 1 L" aria-label="Add an item, with its quantity"><button class="btn prim">Add</button></form>
    ${inUse.length ? `<div class="chips" role="group" aria-label="Store">${["", ...inUse].map(s => `<button class="chip" data-act="store" data-v="${esc(s)}" aria-pressed="${ui.store === s}">${esc(s || "All stores")}</button>`).join("")}</div>` : ""}
    ${ui.store ? `<p class="hint">Showing ${esc(ui.store)} and items for any store.</p>` : ""}
    ${again.length ? `<section class="again"><h3>Quick re-add</h3><div class="chips tight">${again.map(i => `<button class="chip" data-act="again" data-id="${i.id}">${icon("plus")}${esc(i.name)}${i.qty ? ` ${esc(i.qty)}` : ""}</button>`).join("")}</div></section>` : ""}
    ${SECTIONS.map(s => { const l = list.filter(i => i.section === s).sort((a, b) => a.name.localeCompare(b.name)); return l.length ? `<section class="grp"><h3>${esc(s)}</h3><div class="listbox">${l.map(row).join("")}</div></section>` : ""; }).join("") || (S.ready.shopping ? empty("The list is empty", "Type an item with its quantity, like “eggs 12”. You both see it straight away.") : `<p class="center">Fetching the list…</p>`)}
    ${basket.length ? `<section class="grp"><h3>In the bag</h3><div class="listbox">${basket.map(row).join("")}</div></section>` : ""}`;
};
forms.shopadd = f => {
  const { name, qty } = parseItem(f.item.value.slice(0, 140)); if (!name) return; const n = name.slice(0, 100), q = qty.slice(0, 40), old = S.shopping.find(i => i.name.toLowerCase() === n.toLowerCase());
  if (old && !old.got && (!q || q === old.qty)) toast(`${old.name} is already on the list`);
  else if (old) patch("shopping", old.id, { got: false, gotAt: null, ...(q ? { qty: q } : {}), ...(ui.store ? { store: ui.store } : {}) });
  else batch([["put", "shopping", newId("shopping"), { name: n[0].toUpperCase() + n.slice(1), qty: q, section: guessSection(n), store: ui.store, got: false, gotAt: null, times: 0 }]]);
  f.item.value = ""; f.item.focus();
};
actions.store = el => { ui.store = el.dataset.v; render(); };
actions.got = el => { const i = byId("shopping", el.dataset.id); if (i) patch("shopping", i.id, i.got ? { got: false, gotAt: null, times: Math.max(0, i.times - 1) } : { got: true, gotAt: serverTimestamp(), times: i.times + 1 }); };
actions.again = el => patch("shopping", el.dataset.id, { got: false, gotAt: null });
actions.item = el => { const i = byId("shopping", el.dataset.id); if (!i) return;
  openSheet(`<form id="item" data-id="${i.id}">${sheetHead("Edit item")}${field("if-name", "Item", `<input id="if-name" name="name" type="text" maxlength="100" required value="${esc(i.name)}">`)}${field("if-qty", "Quantity", `<input id="if-qty" name="qty" type="text" maxlength="40" value="${esc(i.qty)}" placeholder="2 kg">`)}
    ${field("if-sec", "Section", `<select id="if-sec" name="section">${options(SECTIONS.map(s => [s, s]), i.section)}</select>`)}${field("if-store", "Store", `<input id="if-store" name="store" type="text" maxlength="40" value="${esc(i.store)}" placeholder="Any store">`)}
    <div class="chips tight">${["", ...stores()].slice(0, 12).map(s => `<button type="button" class="chip" data-act="pickstore" data-v="${esc(s)}">${esc(s || "Any store")}</button>`).join("")}</div>
    <div class="row"><button type="button" class="btn" data-act="delitem" data-id="${i.id}">Remove</button><button class="btn prim">Save item</button></div></form>`); };
actions.pickstore = el => { $("#if-store").value = el.dataset.v; };
actions.delitem = el => { closeSheet(); remove("shopping", el.dataset.id); };
forms.item = f => { const d = new FormData(f), name = d.get("name").trim(); if (!name) return; patch("shopping", f.dataset.id, { name, qty: d.get("qty").trim(), section: d.get("section"), store: d.get("store").trim() }); closeSheet(); };
