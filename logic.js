/* Pure date, repeat and text helpers. No Firebase and no DOM in here. */
export const DAY = 864e5;
export const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = n => String(n).padStart(2, "0");
export const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const weekStart = d => { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); }; // Monday
export const toInput = d => `${dkey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const at = (d, h) => { const x = startOfDay(d); x.setHours(h); return x; };
// Default due time (set in Settings), or the end of the day once that time has passed.
let due = [21, 0];
export const setDueTime = s => { const [h, m] = String(s).split(":").map(Number); if (h >= 0 && h < 24 && m >= 0 && m < 60) due = [h, m]; };
export const evening = d => { const x = new Date(d); x.setHours(...due, 0, 0); if (x < new Date() && dkey(x) === dkey(new Date())) x.setHours(23, 59); return x; };

function addMonths(d, n, dom) { // clamps 31 Jan -> 28 Feb, then returns to the 31st in March
  const x = new Date(d), want = dom || x.getDate();
  x.setDate(1); x.setMonth(x.getMonth() + n);
  x.setDate(Math.min(want, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return x;
}
export function addUnits(d, n, unit, dom) {
  return unit === "month" ? addMonths(d, n, dom) : addDays(d, n * (unit === "week" ? 7 : 1));
}
const UNIT = { daily: "day", weekly: "week", monthly: "month" };

/* When does a repeating task come up next?
   skip=true pushes from the due date; otherwise "after" repeats count from the moment it was done. */
export function nextDue(t, now = new Date(), skip = false) {
  const base = t.dueAt ? new Date(t.dueAt) : new Date(now), n = Math.max(1, t.recEvery || 1);
  if (t.recurrence === "weekdays") {
    if (!t.recDays?.length) return addDays(base, 7);
    let x = base; do x = addDays(x, 1); while (x <= now || !t.recDays.includes(x.getDay()));
    return x;
  }
  if (t.recurrence === "after" && !skip) {
    const x = addUnits(now, n, t.recUnit || "day");
    x.setHours(base.getHours(), base.getMinutes(), 0, 0);
    return x;
  }
  const unit = t.recurrence === "after" ? t.recUnit || "day" : UNIT[t.recurrence];
  let x = base; do x = addUnits(x, n, unit, t.recDom); while (x <= now);
  return x;
}
/* Snooze choices. Overdue or undated tasks count from today; the time of day is kept.
   Saturday and Sunday are the next ones after both today and the current due day. */
export function snoozeDates(dueAt, now = new Date()) {
  const base = !dueAt ? evening(now) : dueAt >= startOfDay(now) ? new Date(dueAt) : new Date(new Date(dueAt).setFullYear(now.getFullYear(), now.getMonth(), now.getDate()));
  const on = w => { let x = addDays(base, 1); while (x.getDay() !== w) x = addDays(x, 1); return x; };
  return { day: addDays(base, 1), week: addDays(base, 7), sat: on(6), sun: on(0) };
}
// A weekday repeat must start on one of its own days.
export function firstOn(days, d) { let x = new Date(d); for (let i = 0; i < 7 && days.length && !days.includes(x.getDay()); i++) x = addDays(x, 1); return x; }

export function repeatText(t) {
  const n = t.recEvery || 1, every = u => n === 1 ? `Every ${u}` : `Every ${n} ${u}s`;
  if (t.recurrence === "after") return `${n} ${t.recUnit || "day"}${n > 1 ? "s" : ""} after it's done`;
  if (t.recurrence === "weekdays") return [1, 2, 3, 4, 5, 6, 0].filter(d => t.recDays?.includes(d)).map(d => WD[d]).join(", ");
  return UNIT[t.recurrence] ? every(UNIT[t.recurrence]) : "";
}
const time = d => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export function dayName(d, now = new Date()) {
  const diff = Math.round((startOfDay(d) - startOfDay(now)) / DAY);
  if (diff === 0) return "Today"; if (diff === 1) return "Tomorrow"; if (diff === -1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}
export const fmtDue = d => `${dayName(d)}, ${time(d)}`;
export const fmtDate = d => d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
export function ago(d) {
  const m = d ? Math.round((Date.now() - d) / 6e4) : 0;
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : dayName(d);
}

/* ---- Shopping text ---- */
const QTY = /^(.*\S)\s+((?:\d+(?:[.,/]\d+)?)\s*(?:kgs?|g|gm|grams?|l|ltr|litres?|ml|pcs?|packs?|packets?|dozen|bunch|bottles?|box|boxes|x)?)$/i;
export function parseItem(s) { // "milk 1 L" -> { name: "milk", qty: "1 L" }
  s = s.trim().replace(/\s+/g, " "); const m = s.match(QTY);
  return m ? { name: m[1], qty: m[2] } : { name: s, qty: "" };
}
export const SECTIONS = ["Fruit & veg", "Dairy & eggs", "Kirana", "Meat & fish", "Snacks & drinks", "Household", "Pharmacy", "Pet", "Other"];
const WORDS = {
  Pet: "dog cat pet pedigree treats litter",
  Pharmacy: "tablet tablets medicine crocin dolo bandage sanitizer ors syrup",
  Household: "detergent soap shampoo toothpaste toothbrush tissue tissues surf vim harpic lizol phenyl garbage broom mop foil sponge handwash bulb battery batteries dishwash scrub",
  "Dairy & eggs": "milk curd dahi paneer cheese butter egg eggs cream yogurt buttermilk ghee",
  "Meat & fish": "chicken mutton fish prawn prawns keema",
  "Snacks & drinks": "chips biscuit biscuits namkeen chocolate juice cola soda coffee maggi noodles cookies popcorn",
  Kirana: "atta rice dal rajma chana chole sugar salt oil masala tea poha rava suji besan maida haldi jeera mustard turmeric oats bread honey jam sauce ketchup pasta moong toor urad flour",
  "Fruit & veg": "onion onions tomato tomatoes potato potatoes aloo palak spinach coriander dhania ginger garlic chilli chillies carrot carrots beans bhindi gobi cauliflower cabbage capsicum lemon lemons banana bananas apple apples mango mangoes grapes orange oranges cucumber peas mushroom mushrooms brinjal lauki methi pudina mint papaya pomegranate"
};
export function guessSection(name) {
  const w = name.toLowerCase().split(/[^a-z]+/);
  return Object.keys(WORDS).find(k => { const set = WORDS[k].split(" "); return w.some(x => set.includes(x)); }) || "Other";
}
