# TuKaamKar: setup and updates

## Updating from the first version (about 5 minutes)
Your existing tasks stay. Do the steps in this order.
1. **Rules first.** Firebase Console > Firestore Database > Rules. Replace everything with the contents of `firestore.rules`, put your two User UIDs in place of `UID_OF_PERSON_A` and `UID_OF_PERSON_B` (A is the person who was `a` in the old `config.js`), then **Publish**. The old app keeps working with these rules.
2. **Then the files.** On GitHub open the repo > **Add file > Upload files**, drag in every file from this folder, and commit to `main`. GitHub replaces files with the same name.
3. Wait 1 to 2 minutes, then open the app on each phone, close it fully, and open it again. The first open can still show the old version.

If you see "Firebase is blocking some lists", step 1 wasn't published.

## What each file does
| File | Purpose |
|---|---|
| `config.js` | Firebase config only. Public, so no names or emails |
| `index.html`, `styles.css`, `app.js` | Page, design, sign-in, navigation, recap, settings, alerts |
| `store.js`, `ui.js`, `logic.js` | Firebase sync, shared interface code, dates and repeats |
| `tasks.js`, `calendar.js`, `meals.js`, `shopping.js`, `care.js` | The tabs (`care.js` holds House, with Pets inside it) |
| `settings.js`, `household.js`, `alerts.js` | Settings tab, the settings you share, notifications |
| `library.js` | The ready-made chores. Edit this to change the built-in list |
| `sw.js`, `manifest.json`, icons | Install to home screen, offline use |
| `firestore.rules` | Who can read and write, and what valid data looks like |
| `firebase.json` | Only needed if you use Firebase Hosting |

## Fresh setup
1. Create a project at https://console.firebase.google.com (free Spark plan), add a Web app, and put its config in `config.js`.
2. Authentication > Get started > Email/Password > Enable. Under Users, add both accounts and note each User UID. Under Settings > User actions, turn off sign-up (create).
3. Firestore Database > Create database > Production mode. Paste `firestore.rules` into the Rules tab, replace `UID_OF_PERSON_A` and `UID_OF_PERSON_B` with the two UIDs there, then Publish. Keep the real UIDs, names and emails out of the repo. Each person types their name at first sign-in.
4. Host the files on GitHub Pages (Settings > Pages > main, root). Add `YOUR_USERNAME.github.io` under Authentication > Settings > Authorized domains.
5. Android: Chrome > menu > Install app. iPhone (iOS 16.4+): Safari > Share > Add to Home Screen, and open it from that icon. Then Settings > Enable notifications.

## Alerts
There is no server, so alerts come from the app while it is open or recently used. A closed app alerts when you next open it. Only tasks with "Alert us about this task" switched on alert you. Hand-off requests always show inside the app, whatever the alert setting.

## Data in Firestore
Every document also has `createdBy`, `createdByName`, `createdAt`, `updatedBy`, `updatedByName`, `updatedAt`.

| Collection | Fields |
|---|---|
| `tasks` | title, notes, assignee (`a`/`b`/`both`/`anyone`), dueAt, priority, notificationWorthy, done, doneAt, doneBy, recurrence (`none`/`daily`/`weekly`/`monthly`/`weekdays`/`after`), recEvery, recUnit, recDays, recDom, paused, checklist (map of steps), handoff (from, to, note, status), homeAssignee, parts (who has ticked a "both" task), thanks, area (`chore`/`home`/`pet`), kind, petId, contactId, spawned, series, seq, nextId, act |
| `meals` | id is `date_slot`: date, slot, source (`home`/`order`/`out`), dish, cook, place, note, ingredients (list) |
| `dishes` | name, veg, mins, ingredients (list), notes |
| `shopping` | name, qty, section, store, got, gotAt, times |
| `library` | title, notes, assignee, priority, repeat fields, area, steps (list) |
| `contacts` | name, role, phone, notes |
| `repairs` | title, date, contactId, fixedBy, cost, notes |
| `pets` | name, notes, vetId |
| `household/main` | stores, sections, care (pet care tasks), archiveDays, dueTime |
| `people/a`, `people/b` | name, uid |
| `users/{uid}` | notifyEnabled, leadMinutes, theme, mode |

Two fields do double duty so that no rules change was needed: `times` in `shopping` is the purchase count, plus 1,000,000 when the item is on the frequently ordered list; `recDays` on a snoozed daily, weekly or monthly task holds its original `[year, month, day]`.

Maintenance and pet care are ordinary tasks with an `area`, which is why they can be handed off, ticked and thanked too.
The app loads open tasks, 45 days of finished ones (for the recap), and the full house and pet history. The archive is a view of older finished tasks, not a separate copy; it loads only when opened, and nothing is deleted.

## Free plan limits
Firestore's free daily allowance is commonly quoted as 50,000 reads and 20,000 writes. Two people stay far below that. Current numbers: https://firebase.google.com/pricing
