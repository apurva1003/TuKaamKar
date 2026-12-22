/* Weekly meal grid and dish library. One document per meal, id = date_slot, so a slot can never double up. */
import { S, other, nameOf, byId, put, add, patch, remove, batch, batchEach, newId } from "./store.js";
import { $, esc, icon, views, actions, forms, changes, openSheet, closeSheet, sheetHead, seg, options, field, subnav, empty, toast, render } from "./ui.js";
import { dkey, fromKey, addDays, weekStart, startOfDay, WD, DAY, parseItem } from "./logic.js";
import { sectionFor } from "./household.js";

export const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"]];
const VEG = { veg: "Veg", egg: "Egg", nonveg: "Non-veg" }, SRC = [["home", "Cook at home"], ["order", "Order in"], ["out", "Eat out"]];
const ui = { page: "week", offset: 0 };
const mealAt = (k, slot) => S.meals.find(m => m.id === `${k}_${slot}`);
const days = () => { const s = addDays(weekStart(new Date()), ui.offset * 7); return [...Array(7)].map((_, i) => addDays(s, i)); };
const lines = s => s.split("\n").map(x => x.trim().slice(0, 120)).filter(Boolean).slice(0, 40);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const outside = m => m.source !== "home";

function cell(k, [slot, label], d) {
  const m = mealAt(k, slot), day = d.toLocaleDateString([], { weekday: "long" });
  if (!m) return `<button class="cell none" data-act="cell" data-v="${k}_${slot}" aria-label="Plan ${day} ${label.toLowerCase()}">${icon("plus")}</button>`;
  const text = outside(m) ? m.place || (m.source === "order" ? "Order in" : "Eat out") : m.dish || "Dish to decide";
  return `<button class="cell ${outside(m) ? "outside" : m.cook}" data-act="cell" data-v="${k}_${slot}" aria-label="${day} ${label.toLowerCase()}: ${esc(text)}, ${outside(m) ? (m.source === "order" ? "ordered in" : "eating out") : "cooked by " + esc(nameOf(m.cook))}">${outside(m) ? icon(m.source === "order" ? "bike" : "out") : ""}<span>${esc(text)}</span></button>`;
}
function week() {
  const ds = days(), today = dkey(new Date()), f = d => d.toLocaleDateString([], { day: "numeric", month: "short" });
  const planned = S.meals.filter(m => m.date >= dkey(ds[0]) && m.date <= dkey(ds[6])), out = new Set(planned.filter(outside).map(m => m.date)).size;
  return `<div class="wk"><button class="icon" data-act="week" data-v="-1" aria-label="Previous week" ${ui.offset <= -4 ? "disabled" : ""}>${icon("left")}</button><h2>${ui.offset === 0 ? "This week" : ui.offset === 1 ? "Next week" : ui.offset === -1 ? "Last week" : f(ds[0])}<small>${f(ds[0])} to ${f(ds[6])}</small></h2><button class="icon" data-act="week" data-v="1" aria-label="Next week">${icon("right")}</button></div>
    <div class="grid"><span></span>${SLOTS.map(s => `<b>${s[1]}</b>`).join("")}
    ${ds.map(d => { const k = dkey(d); return `<button class="day ${k === today ? "now" : ""}" data-act="day" data-v="${k}" aria-label="${d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}: mark the day as outside food"><b>${WD[d.getDay()]}</b>${d.getDate()}</button>${SLOTS.map(s => cell(k, s, d)).join("")}`; }).join("")}</div>
    <p class="legend"><span class="a">${esc(nameOf("a"))}</span><span class="b">${esc(nameOf("b"))}</span><span class="both">Both</span><span class="outside">Outside food</span></p>
    <p class="hint">Tap a slot to plan it, or a day to mark it as outside food.${out ? ` Outside food on ${out} day${out > 1 ? "s" : ""} this week.` : ""}</p>
    <div class="row">${planned.length ? "" : `<button class="btn" data-act="copyweek">Copy the week before</button>`}<button class="btn" data-act="weekshop">${icon("shopping")}Add ingredients to shopping</button></div>`;
}
function dishes() {
  const l = [...S.dishes].sort((a, b) => a.name.localeCompare(b.name));
  if (!l.length) return empty("No dishes yet", "Save what you cook often. Dishes with ingredients can fill your shopping list.", `<button class="btn prim" data-act="dish" data-id="">Add a dish</button>`);
  const last = n => S.meals.filter(m => m.dish && same(m.dish, n) && m.date <= dkey(new Date())).map(m => m.date).sort().pop();
  return `<div class="row"><button class="btn prim" data-act="dish" data-id="">Add a dish</button></div><div class="listbox">${l.map(d => { const w = last(d.name), n = w && Math.round((startOfDay(new Date()) - fromKey(w)) / DAY); return `<button class="line" data-act="dish" data-id="${d.id}"><span class="veg ${d.veg}" role="img" aria-label="${VEG[d.veg]}"></span><span class="open"><span class="t">${esc(d.name)}</span><span class="m">${d.mins ? `<span>${d.mins} min</span>` : ""}<span>${d.ingredients.length ? `${d.ingredients.length} ingredients` : "No ingredients yet"}</span>${w ? `<span>${n === 0 ? "Made today" : n === 1 ? "Made yesterday" : `Made ${n} days ago`}</span>` : ""}</span></span>${icon("right")}</button>`; }).join("")}</div>`;
}
views.meals = () => `<div class="bar">${subnav("mealpage", [["week", "Week"], ["dishes", "Dishes"]], ui.page)}</div>${ui.page === "week" ? week() : dishes()}`;
actions.mealpage = el => { ui.page = el.dataset.v; render(); };
actions.week = el => { ui.offset = Math.max(-4, ui.offset + +el.dataset.v); render(); };

/* ---- One meal ---- */
actions.cell = el => {
  const id = el.dataset.v, [k, slot] = id.split("_"), m = S.meals.find(x => x.id === id) || { source: "home", dish: "", cook: S.me, place: "", note: "" }, ing = m.ingredients || [];
  const places = [...new Set(S.meals.map(x => x.place).filter(Boolean))].slice(0, 20), top = [...S.dishes].sort((a, b) => a.name.localeCompare(b.name));
  openSheet(`<form id="meal" data-id="${id}">${sheetHead(`${fromKey(k).toLocaleDateString([], { weekday: "long" })} ${slot}`)}
    <div data-change="src">${seg("source", SRC, m.source, "Where the food comes from")}</div>
    <div data-src="home" ${m.source === "home" ? "" : "hidden"}>${field("mf-dish", "Dish (optional)", `<input id="mf-dish" name="dish" type="text" maxlength="100" list="mf-dishes" autocomplete="off" value="${esc(m.dish)}"><datalist id="mf-dishes">${top.map(d => `<option value="${esc(d.name)}">`).join("")}</datalist>`)}
      ${top.length ? `<div class="chips tight">${top.slice(0, 8).map(d => `<button type="button" class="chip" data-act="pickdish" data-v="${esc(d.name)}">${esc(d.name)}</button>`).join("")}</div>` : ""}
      <div class="f">Who makes it</div>${seg("cook", [["a", esc(nameOf("a")), "a"], ["b", esc(nameOf("b")), "b"], ["both", "Both", "both"], ["other", "Someone else"]], m.cook || S.me, "Who makes it")}
      ${field("mf-ing", "Ingredients to buy, one per line", `<textarea id="mf-ing" name="ing" rows="3" maxlength="2000" placeholder="Onion 2&#10;Curd 500 g">${esc(ing.join("\n"))}</textarea>`)}
      <button type="button" class="link" id="mf-fill" data-act="filling" ${dishFor(m.dish) ? "" : "hidden"}>Fill in this dish's saved ingredients</button>
      <label class="sw"><input type="checkbox" name="shop" checked> Add new ingredients to the shopping list</label>
      <label class="sw"><input type="checkbox" name="keep" checked> Save new dishes to the dish library</label></div>
    <div data-src="outside" ${m.source === "home" ? "hidden" : ""}>${field("mf-place", "From where? (optional)", `<input id="mf-place" name="place" type="text" maxlength="100" list="mf-places" autocomplete="off" value="${esc(m.place)}"><datalist id="mf-places">${places.map(p => `<option value="${esc(p)}">`).join("")}</datalist>`)}</div>
    ${field("mf-note", "Note", `<input id="mf-note" name="note" type="text" maxlength="300" value="${esc(m.note)}" placeholder="Soak the rajma the night before">`)}
    <div class="row">${m.id ? `<button type="button" class="btn" data-act="clearmeal" data-v="${id}">Clear</button>` : `<button type="button" class="btn" data-act="close">Cancel</button>`}<button class="btn prim">Save meal</button></div></form>`);
};
changes.src = e => e.form.querySelectorAll("[data-src]").forEach(x => { x.hidden = (x.dataset.src === "home") !== (e.value === "home"); });
const dishFor = name => name && S.dishes.find(d => same(d.name, name) && d.ingredients.length);
const syncFill = () => { $("#mf-fill").hidden = !dishFor($("#mf-dish").value); };
document.addEventListener("input", e => { if (e.target.id === "mf-dish") syncFill(); });
actions.pickdish = el => { $("#mf-dish").value = el.dataset.v; syncFill(); };
actions.filling = () => { const d = dishFor($("#mf-dish").value), box = $("#mf-ing"), have = lines(box.value); if (d) box.value = [...have, ...d.ingredients.filter(i => !have.some(h => same(parseItem(h).name, parseItem(i).name)))].join("\n"); };
actions.clearmeal = el => { remove("meals", el.dataset.v); closeSheet(); };
const doc = (id, d) => { const [date, slot] = id.split("_"); return { date, slot, source: "home", dish: "", cook: null, place: "", note: "", ...d }; };
forms.meal = f => {
  const d = new FormData(f), source = d.get("source"), dish = d.get("dish").trim(), id = f.dataset.id;
  const ing = source === "home" ? lines(d.get("ing")) : [], before = S.meals.find(x => x.id === id)?.ingredients || [];
  put("meals", id, doc(id, source === "home" ? { dish, cook: d.get("cook"), note: d.get("note").trim(), ...(ing.length ? { ingredients: ing } : {}) } : { source, place: d.get("place").trim(), note: d.get("note").trim() }));
  if (dish && source === "home" && d.get("keep") && !S.dishes.some(x => same(x.name, dish))) add("dishes", { name: dish, veg: "veg", mins: null, ingredients: ing, notes: "" });
  closeSheet(); const fresh = ing.filter(i => !before.includes(i)); if (d.get("shop") && fresh.length) send(fresh);
};
/* ---- Whole day outside ---- */
actions.day = el => { const k = el.dataset.v; openSheet(`<form id="dayout" data-id="${k}">${sheetHead(fromKey(k).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }))}<p class="hint">Mark this day as outside food. It replaces whatever is planned in the meals you tick.</p>
  ${seg("source", SRC.slice(1), "out", "Outside food")}<div class="f">Which meals</div><div class="seg">${SLOTS.map(([v, l]) => `<label><input type="checkbox" name="slot" value="${v}" ${mealAt(k, v)?.source === "home" ? "" : "checked"}><span>${l}</span></label>`).join("")}</div>
  ${field("do-place", "From where? (optional)", `<input id="do-place" name="place" type="text" maxlength="100">`)}<p class="err" role="alert"></p><div class="row"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn prim">Mark the day</button></div></form>`); };
forms.dayout = f => { const d = new FormData(f), slots = d.getAll("slot"); if (!slots.length) { $(".err", f).textContent = "Tick at least one meal."; return; }
  batch(slots.map(s => { const id = `${f.dataset.id}_${s}`; return ["put", "meals", id, doc(id, { source: d.get("source"), place: d.get("place").trim() })]; })); closeSheet(); };
actions.copyweek = () => { const ds = days(), src = ds.flatMap(d => SLOTS.map(([s]) => [mealAt(dkey(addDays(d, -7)), s), `${dkey(d)}_${s}`])).filter(x => x[0]);
  if (!src.length) return toast("The week before is empty too."); batchEach(src.map(([m, id]) => ["put", "meals", id, doc(id, { source: m.source, dish: m.dish, cook: m.cook, place: m.place, note: m.note, ...(m.ingredients ? { ingredients: m.ingredients } : {}) })])); toast(`Copied ${src.length} meals`); };

/* ---- Dishes ---- */
actions.dish = el => { const d = byId("dishes", el.dataset.id) || { name: "", veg: "veg", mins: "", ingredients: [], notes: "" };
  openSheet(`<form id="dish" data-id="${d.id || ""}">${sheetHead(d.id ? esc(d.name) : "New dish")}${field("df-name", "Name", `<input id="df-name" name="name" type="text" maxlength="100" required value="${esc(d.name)}">`)}
    <div class="f">Type</div>${seg("veg", Object.entries(VEG), d.veg, "Type")}${field("df-ing", "Ingredients, one per line", `<textarea id="df-ing" name="ing" rows="5" maxlength="2000" placeholder="Rajma 250 g&#10;Onion 2&#10;Tomato 3">${esc(d.ingredients.join("\n"))}</textarea>`)}
    ${field("df-mins", "Minutes to make", `<input id="df-mins" name="mins" type="number" min="1" max="600" value="${d.mins || ""}">`)}${field("df-notes", "Notes or recipe link", `<textarea id="df-notes" name="notes" rows="2" maxlength="2000">${esc(d.notes)}</textarea>`)}
    ${d.id && d.ingredients.length ? `<div class="row"><button type="button" class="btn" data-act="dishshop" data-id="${d.id}">${icon("shopping")}Add ingredients to shopping</button></div>` : ""}
    <div class="row">${d.id ? `<button type="button" class="btn" data-act="deldish" data-id="${d.id}">Delete</button>` : ""}<button class="btn prim">Save dish</button></div></form>`); };
forms.dish = f => { const d = new FormData(f), data = { name: d.get("name").trim(), veg: d.get("veg"), mins: parseInt(d.get("mins"), 10) || null, notes: d.get("notes").trim(), ingredients: lines(d.get("ing")) };
  if (!data.name) return; f.dataset.id ? patch("dishes", f.dataset.id, data) : add("dishes", data); closeSheet(); };
actions.deldish = el => { const d = byId("dishes", el.dataset.id); if (d && confirm(`Delete “${d.name}” from the dish library?`)) { closeSheet(); remove("dishes", d.id); } };

/* Ingredients -> shopping list. Anything already waiting on the list is left alone. */
export function shopOps(lines) {
  const seen = new Set(), ops = [];
  lines.map(parseItem).forEach(({ name, qty }) => { const key = name.toLowerCase(); if (!name || seen.has(key)) return; seen.add(key);
    const old = S.shopping.find(x => same(x.name, name));
    if (!old) ops.push(["put", "shopping", newId("shopping"), { name: name.slice(0, 100), qty: qty.slice(0, 40), section: sectionFor(name), store: "", got: false, gotAt: null, times: 0 }]);
    else if (old.got) ops.push(["patch", "shopping", old.id, { got: false, gotAt: null, qty: qty.slice(0, 40) || old.qty }]); });
  return ops;
}
function send(list) { const ops = shopOps(list); if (!list.length) return toast("No ingredients saved for these meals yet. Add them to a meal or a dish."); if (ops.length) batchEach(ops); toast(ops.length ? `Added ${ops.length} item${ops.length > 1 ? "s" : ""} to shopping` : "Everything is already on the list"); }
actions.dishshop = el => { const d = byId("dishes", el.dataset.id); closeSheet(); if (d) send(d.ingredients); };
actions.weekshop = () => { const ds = days().map(dkey), from = dkey(new Date()); send(S.meals.filter(m => ds.includes(m.date) && m.date >= from && m.source === "home").flatMap(m => m.ingredients || dishFor(m.dish)?.ingredients || [])); };
