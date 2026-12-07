# TuKaamKar: setup (about 20 minutes)

Files: `index.html`, `sw.js`, `manifest.json`, `firebase.json`, `firestore.rules`, and 3 PNG icons. Keep them all in one folder.

## 1. Create the Firebase project and get the config
1. Go to https://console.firebase.google.com and click **Add project**. Name it (e.g. `tukaamkar`). Turn Google Analytics off. Stay on the free **Spark** plan.
2. On the project home, click the **</>** (Web) icon, give the app a nickname, and skip "Firebase Hosting" for now.
3. Copy the `firebaseConfig` values. Paste them into the marked block at the top of the script in `index.html`.
4. In the same block, set both `PEOPLE` names and emails.

## 2. Turn on login and lock it to two people
1. **Build > Authentication > Get started > Email/Password > Enable > Save**.
2. **Users tab > Add user**: create your account and your wife's account (email + password each).
3. Stop anyone else getting in, in three layers:
   - The app has no sign-up screen.
   - `firestore.rules` only allows the two emails listed in `allowed()`. Edit those emails (lowercase). This is the layer that really protects your data: a stranger could technically create an Auth account, but could never read or write a task.
   - In Authentication > Settings > User actions, untick "Enable create (sign-up)" if your console shows that option.

## 3. Create Firestore and paste the rules
1. **Build > Firestore Database > Create database > Production mode**. Pick a region near you (e.g. `asia-south1`, Mumbai).
2. Open the **Rules** tab, paste the contents of `firestore.rules` (with your emails), click **Publish**. Step 4 can also deploy them from the CLI.

## 4. Deploy with Firebase Hosting (free)
1. Install Node.js (https://nodejs.org), then in a terminal: `npm install -g firebase-tools`
2. `firebase login`
3. In the TuKaamKar folder run `firebase init`. Choose **Hosting** and **Firestore**, pick your existing project, and when asked about the public directory or rules file, keep the existing `firebase.json` and `firestore.rules` (answer **No** to overwrite).
4. `firebase deploy`
5. Open the URL it prints (`https://YOUR_PROJECT.web.app`).

## 5. Install on both phones and turn on notifications
**Android (Chrome):** open the URL, tap menu **⋮ > Install app**, open it from the home screen, then **⚙️ > Enable notifications > Allow**.

**iPhone (Safari only, iOS 16.4 or later):**
1. Open the URL in **Safari**.
2. Tap **Share > Add to Home Screen > Add**.
3. Open TuKaamKar **from the Home Screen icon** (not from Safari).
4. Tap **⚙️ > Enable notifications > Allow**. iOS only offers this inside the installed app.

Then add a task with "Notify me about this task" switched on and check the other phone.

## What notifications can and can't do
There is no server, so alerts are made by the app itself: a listener catches the other person's changes, and a 30-second timer checks due times. They work while the app is open or recently running (phones eventually freeze background apps). A fully closed app gets nothing until it is opened; then missed changes and overdue flags alert straight away.

Alert rules: only tasks with "Notify me" on ever alert. You get (a) the other person's creates/edits of flagged tasks, (b) flagged tasks assigned to you or "Anyone" due within your lead time, (c) those same tasks once overdue.

Real background push needs FCM plus a server, which is not available on Spark. `sw.js` already has a `push` handler for that day.

## Firestore data structure
Collection `tasks`, one document per task (auto ID):

| Field | Type | Notes |
|---|---|---|
| title | string | 1-200 chars |
| notes | string | up to 2000 |
| assignee | string | `a`, `b` or `anyone` (a/b = `PEOPLE` in index.html) |
| dueAt | timestamp or null | |
| recurrence | string | `none`, `daily`, `weekly`, `monthly` |
| priority | string | `low`, `med`, `high` |
| notificationWorthy | bool | default false |
| done | bool | |
| doneAt | timestamp or null | |
| spawned | bool | true once the next occurrence exists (stops duplicates if you un-tick and re-tick) |
| createdBy / createdByName | string | uid / display name |
| createdAt | timestamp | server time |
| updatedBy / updatedByName | string | "last edited by" |
| updatedAt | timestamp | server time |

Collection `users`, document ID = uid: `notifyEnabled` (bool), `leadMinutes` (15, 60 or 180).

## Free-tier (Spark) limits that matter here
Check https://firebase.google.com/pricing for current numbers; these are the commonly quoted ones.
- Firestore: 1 GiB stored, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day. Two people with dozens of tasks stay far below this. Every document a listener receives counts as a read.
- Hosting: 10 GB storage and about 10 GB/month transfer (360 MB/day). This app is well under 1 MB.
- Authentication (email/password): free for this use.
- Cloud Functions: not available on Spark (not used).
- FCM messages are free, but sending them needs a server.
- If a quota is hit, Spark pauses that service until it resets; it never charges you.
