/* Settings both of you share: one document, household/main. Anything not set yet uses the defaults here. */
import { S, put, patch } from "./store.js";
import { SECTIONS, guessSection, addDays, startOfDay, setDueTime } from "./logic.js";
export const DEFAULTS = {
  stores: ["Local market", "DMart", "BigBasket", "Blinkit", "Zepto", "Pharmacy"], sections: SECTIONS, archiveDays: 7, dueTime: "21:00",
  // every: null means "no fixed repeat". Intervals are only starting points; follow your vet.
  care: [{ id: "vet", name: "Vet visit", every: null, unit: "month" }, { id: "vaccine", name: "Vaccination", every: 12, unit: "month" }, { id: "deworm", name: "Deworming", every: 3, unit: "month" },
    { id: "tick", name: "Tick medicine", every: 1, unit: "month" }, { id: "groom", name: "Grooming", every: 1, unit: "month" }]
};
const doc = () => S.household.find(h => h.id === "main");
export const setting = k => doc()?.[k] ?? DEFAULTS[k];
export const save = data => doc() ? patch("household", "main", data, "save settings") : put("household", "main", data, "save settings");
export const applyHousehold = () => setDueTime(setting("dueTime"));

const uniq = l => [...new Set(l.filter(Boolean))];
export const stores = () => uniq([...setting("stores"), ...S.shopping.map(i => i.store)]);
// "Other" is always last, and a removed section stays visible while items still use it.
export const sections = () => uniq([...setting("sections").filter(s => s !== "Other"), ...S.shopping.map(i => i.section).filter(s => s !== "Other"), "Other"]);
export const sectionFor = name => { const g = guessSection(name); return setting("sections").includes(g) ? g : "Other"; };
export const careType = id => setting("care").find(c => c.id === id);
// Finished this many days ago or earlier = archived. Works on whole days.
export const archiveCut = () => addDays(startOfDay(new Date()), 1 - setting("archiveDays"));
