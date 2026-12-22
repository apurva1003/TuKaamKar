/* Firebase connection, live listeners and writes.
   Firestore applies writes on the phone first, so the screen updates instantly and offline changes
   queue up. If the server rejects one, Firestore rolls it back and we tell the person. */
import { firebaseConfig, PEOPLE } from "./config.js";
import { dkey, addDays } from "./logic.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, onSnapshot,
  setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, deleteField, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
export { PEOPLE, onAuthStateChanged, signInWithEmailAndPassword, signOut, serverTimestamp, deleteField };

export const LISTS = ["meals", "dishes", "shopping", "library", "contacts", "repairs", "pets"];
export const S = { user: null, me: null, tab: "tasks", online: navigator.onLine, errors: {}, ready: {},
  settings: { notifyEnabled: false, leadMinutes: 60 }, tasks: [] };
LISTS.forEach(l => S[l] = []);
export const other = () => S.me === "a" ? "b" : "a";
export const nameOf = k => k === "anyone" ? "Anyone" : k === "both" ? "Both of us" : k === "other" ? "Someone else" : PEOPLE[k]?.name || "?";
export const byId = (list, id) => S[list].find(x => x.id === id);

const dates = ["dueAt", "doneAt", "updatedAt", "createdAt", "gotAt"];
function parse(d) {
  const x = { ...d.data({ serverTimestamps: "estimate" }), id: d.id, pending: d.metadata.hasPendingWrites };
  dates.forEach(k => { if (x[k]?.toDate) x[k] = x[k].toDate(); });
  return x;
}
// Tasks saved by the first version of the app lack the newer fields; fill them in here.
const TASK = { area: "chore", kind: null, petId: null, contactId: null, recEvery: 1, recUnit: "day", recDays: [], recDom: null, paused: false,
  checklist: {}, handoff: null, homeAssignee: null, doneBy: null, thanks: {}, parts: {}, act: "", series: null, seq: 0, nextId: null };

let unsubs = [], parts = {}, hooks = {};
export function connect({ onChange, onTasks }) {
  disconnect(); hooks = { onChange, onTasks };
  const listen = (key, q, apply) => unsubs.push(onSnapshot(q, { includeMetadataChanges: true }, snap => {
    delete S.errors[key]; S.ready[key] = true; apply(snap.docs.map(parse)); onChange();
  }, e => { console.error(key, e); S.errors[key] = e.code || "error"; S.ready[key] = true; onChange(); }));
  const tasks = collection(db, "tasks"), since = Timestamp.fromDate(addDays(new Date(), -45));
  const part = key => docs => {
    parts[key] = docs;
    const m = new Map(); Object.values(parts).flat().forEach(t => m.set(t.id, { ...TASK, ...t }));
    const before = S.tasks; S.tasks = [...m.values()];
    if (tasksReady()) onTasks(before, S.tasks);
  };
  // Open tasks + the last 45 days of finished ones + full history for house and pet care.
  listen("open", query(tasks, where("done", "==", false)), part("open"));
  listen("done", query(tasks, where("doneAt", ">=", since)), part("done"));
  listen("care", query(tasks, where("area", "in", ["home", "pet"])), part("care"));
  LISTS.forEach(l => listen(l, l === "meals" ? query(collection(db, l), where("date", ">=", dkey(addDays(new Date(), -35)))) : collection(db, l),
    docs => { S[l] = docs; }));
  unsubs.push(onSnapshot(doc(db, "users", S.user.uid), s => { if (s.exists()) Object.assign(S.settings, s.data()); onChange(); }, () => {}));
}
export function disconnect() {
  unsubs.forEach(f => f()); unsubs = []; parts = {}; S.tasks = []; S.ready = {}; S.errors = {}; LISTS.forEach(l => S[l] = []);
}
export const tasksReady = () => S.ready.open && S.ready.done && S.ready.care;

/* ---- Writes ---- */
let onFail = () => {};
export const setFailHandler = f => onFail = f;
const guard = (p, what) => p.catch(e => { console.error(e); onFail(what, e); });
export const newId = c => doc(collection(db, c)).id;
const edited = () => ({ updatedBy: S.user.uid, updatedByName: PEOPLE[S.me].name, updatedAt: serverTimestamp() });
const created = () => ({ createdBy: S.user.uid, createdByName: PEOPLE[S.me].name, createdAt: serverTimestamp(), ...edited() });
const enc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v instanceof Date ? Timestamp.fromDate(v) : v]));

export function put(c, id, data, what = "save that") { guard(setDoc(doc(db, c, id), { ...enc(data), ...created() }), what); return id; }
export const add = (c, data, what) => put(c, newId(c), data, what);
export const patch = (c, id, data, what = "save that change") => { guard(updateDoc(doc(db, c, id), { ...enc(data), ...edited() }), what); };
export const remove = (c, id) => { guard(deleteDoc(doc(db, c, id)), "delete that"); };
// ops: ["put"|"patch"|"del", collection, id, data] - all succeed or all fail together
export function batch(ops, what = "save that") {
  const b = writeBatch(db);
  ops.forEach(([op, c, id, data]) => { const r = doc(db, c, id);
    if (op === "put") b.set(r, { ...enc(data), ...created() }); else if (op === "patch") b.update(r, { ...enc(data), ...edited() }); else b.delete(r); });
  guard(b.commit(), what);
}
// Long lists that don't need to be all-or-nothing go in small groups.
export const batchEach = (ops, what) => { for (let i = 0; i < ops.length; i += 10) batch(ops.slice(i, i + 10), what); };
export const saveSettings = () => guard(setDoc(doc(db, "users", S.user.uid), { notifyEnabled: !!S.settings.notifyEnabled, leadMinutes: S.settings.leadMinutes }), "save settings");
