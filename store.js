/* Firebase connection, live listeners and writes.
   Firestore applies writes on the phone first, so the screen updates instantly and offline changes
   queue up. If the server rejects one, Firestore rolls it back and we tell the person. */
import { firebaseConfig } from "./config.js";
import { dkey, addDays } from "./logic.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, orderBy, limit, onSnapshot,
  setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, deleteField, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
export { onAuthStateChanged, signInWithEmailAndPassword, signOut, serverTimestamp, deleteField };

// The two people. Names come from Firestore after sign-in, never from the public code.
export const PEOPLE = { a: { name: "Partner" }, b: { name: "Partner" } };
let stopPeople = null;
export function watchPeople(onPeople, onDenied) {
  unwatchPeople();
  stopPeople = onSnapshot(collection(db, "people"), { includeMetadataChanges: true }, snap => {
    let me = null;
    snap.docs.forEach(d => { if (d.metadata.hasPendingWrites || !PEOPLE[d.id]) return; PEOPLE[d.id].name = d.data().name; if (d.data().uid === S.user?.uid) me = d.id; });
    onPeople(me, snap.metadata.fromCache);
  }, e => { console.error("people", e); onDenied(e); });
}
export function unwatchPeople() { stopPeople?.(); stopPeople = null; PEOPLE.a.name = PEOPLE.b.name = "Partner"; }
// The rules decide which slot each account owns, so try one and then the other.
export async function saveName(name) {
  for (const k of ["a", "b"]) try { return await setDoc(doc(db, "people", k), { name, uid: S.user.uid }); } catch (e) { if (e.code !== "permission-denied" || k === "b") throw e; }
}

export const LISTS = ["meals", "dishes", "shopping", "library", "contacts", "repairs", "pets", "household"];
export const S = { user: null, me: null, tab: "tasks", online: navigator.onLine, errors: {}, ready: {},
  settings: { notifyEnabled: false, leadMinutes: 60 }, archive: null, tasks: [] };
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

let unsubs = [], parts = {}, listenTo = null, doneDays = 0, stopDone = null, stopArchive = null;
export function connect({ onChange, onTasks }) {
  disconnect();
  const listen = (key, q, apply) => { const stop = onSnapshot(q, { includeMetadataChanges: true }, snap => {
    delete S.errors[key]; S.ready[key] = true; apply(snap.docs.map(parse)); onChange();
  }, e => { console.error(key, e); S.errors[key] = e.code || "error"; S.ready[key] = true; onChange(); }); unsubs.push(stop); return stop; };
  const tasks = collection(db, "tasks");
  const part = key => docs => {
    parts[key] = docs;
    const m = new Map(); Object.values(parts).flat().forEach(t => m.set(t.id, { ...TASK, ...t }));
    const before = S.tasks; S.tasks = [...m.values()];
    if (tasksReady()) onTasks(before, S.tasks);
  };
  listenTo = {
    done(days) { stopDone?.(); doneDays = days; stopDone = listen("done", query(tasks, where("doneAt", ">=", Timestamp.fromDate(addDays(new Date(), -days)))), part("done")); },
    archive(before, n) { stopArchive?.(); S.archive = { n, ready: false }; stopArchive = listen("archive", query(tasks, where("doneAt", "<", Timestamp.fromDate(before)), orderBy("doneAt", "desc"), limit(n)), docs => { S.archive = { n, ready: true, all: docs.length < n, oldest: docs.length ? docs[docs.length - 1].doneAt : null }; part("archive")(docs); }); }
  };
  // Open tasks + recently finished ones (45 days, for the recap) + full history for house and pet care. The archive loads only when opened.
  listen("open", query(tasks, where("done", "==", false)), part("open"));
  listenTo.done(45);
  listen("care", query(tasks, where("area", "in", ["home", "pet"])), part("care"));
  LISTS.forEach(l => listen(l, l === "meals" ? query(collection(db, l), where("date", ">=", dkey(addDays(new Date(), -35)))) : collection(db, l),
    docs => { S[l] = docs; if (l === "household") { const n = (docs[0]?.archiveDays || 0) + 1; if (n > doneDays) listenTo.done(n); } }));
  unsubs.push(onSnapshot(doc(db, "users", S.user.uid), s => { if (s.exists()) Object.assign(S.settings, s.data()); S.ready.user = true; onChange(); }, () => {}));
}
export const loadArchive = (before, n = 60) => listenTo?.archive(before, n);
export function closeArchive() { stopArchive?.(); stopArchive = null; S.archive = null; delete S.errors.archive; if (parts.archive) { delete parts.archive; const m = new Map(); Object.values(parts).flat().forEach(t => m.set(t.id, { ...TASK, ...t })); S.tasks = [...m.values()]; } }
export function disconnect() {
  stopDone = stopArchive = listenTo = null; S.archive = null;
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
export const saveSettings = () => guard(setDoc(doc(db, "users", S.user.uid), { notifyEnabled: !!S.settings.notifyEnabled, leadMinutes: S.settings.leadMinutes, ...(S.settings.theme ? { theme: S.settings.theme } : {}), ...(S.settings.mode ? { mode: S.settings.mode } : {}) }), "save settings");
