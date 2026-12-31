# Workout Log

A simple web page for logging strength workouts and tracking weekly progress toward a goal of 5 training days.

Built with plain HTML, CSS and JavaScript, with Firebase for Google sign-in and storing workouts. There is no build step and no server of our own.

**In progress:** this version adds Google sign-in and syncing between devices. So far it only runs on your own computer, with either a pretend database or the real one. The live site still runs version 1.0, which has neither feature.

## Features

- Sign in with Google to open your log, and sign out when you're done
- See the same workouts on every device you sign in on, updated live
- Add and delete exercises without a signal while the page is open. They sync by themselves later, and a status line shows what is still waiting
- Log an exercise with its date, sets, reps, weight in pounds and an optional target rep range
- See whether your reps were below, within or above the target
- Track the days trained this week, Monday to Sunday, and click a day to log for it
- Get suggestions from 40 common exercises while typing, or enter your own
- Download a backup of your workouts (loading one is being rebuilt to work with accounts)
- Switch between light and dark themes

## Run it

The live version is at https://workout-log-mvsd.netlify.app. Every push to `main` updates it.

To run it on your computer instead:

1. Download or clone this repo. You need [Node.js](https://nodejs.org) 22 or newer, and [Java](https://adoptium.net) (JDK) 25 or newer for the pretend database.
2. Run `npm install` once.
3. Run `npm start`, then open http://localhost:4173.
4. Click **Sign in with Google**, then **Add new account**, and make up a user. No real Google account is used.

Press Control-C to stop it. The fake users and their workouts are erased, so you'll start fresh next time. If the page still shows you signed in after a restart, sign out and make up a new user, because the old one no longer exists and can't sync. You need an internet connection, because the Firebase library loads from Google.

Opening `site/index.html` directly no longer works, because browsers block sign-in code in pages opened as files.

It has been tested in Brave. Other browsers haven't been tested yet.

### Use the real project

`npm run start:real` opens the same page with the real Firebase project, so you sign in with a real Google account. **Workouts you add are kept** until you delete them. It doesn't need Java. Stop `npm start` first, because both use the same address.

The settings in `site/firebase-config.js` are public, not secret, because every visitor's browser needs them. The access rules protect the data. Never commit a service account key, which skips those rules.

After changing `firestore.rules`, run the tests, then paste the file into the Firebase console under **Firestore Database** > **Rules** and click **Publish**. Nothing publishes it automatically.

## Run the tests

The tests use the real page in a browser and never touch your own workouts. They use the Firebase emulators, pretend versions of Google sign-in and the database that run on your computer. The access rules, which keep each account private, are tested by calling the database directly. The test browser is blocked from the real project.

1. Run `npm install` once.
2. Stop `npm start` or `npm run start:real` if it's running, because the tests start their own copy.
3. Run `npm test`. It downloads a test browser the first time, then runs every test.

The tools `npm install` adds are only for running and testing on your computer. Only the `site` folder goes live.

## Where workouts are saved

Workouts are saved to your account in Firestore, Firebase's database, and appear on every device where you're signed in. The access rules in `firestore.rules` let only you reach them. With `npm start`, that database is a pretend one on your computer.

Changes are saved on your device first, then sent. If there's no signal, they wait there, even if you close the browser, and sync once the page is open and online. If the database refuses a change, a red box names it until you dismiss it.

Opening the page still needs a connection. Workouts also stay on the device after you sign out, so don't use this version on a shared computer. Both are being worked on.

Workouts saved in a browser by version 1.0 stay there unchanged, but aren't shown. Copying them into an account is still to come.

## Good to know

- Only the current week can be changed. Past weeks are saved but locked, and aren't shown.
- Wednesday and Sunday are planned rest days, but a workout on either one still counts.
- Entries can't be edited. Delete the entry and add it again. The access rules accept a second copy of an entry only if it's identical, because the app may send one again after a dropped connection.

The weekly goal, rest days and suggested exercises are at the top of `site/script.js`.

## Files

| File | What it does |
| --- | --- |
| `site/index.html` | The page: sign-in, form, progress, list and backup buttons |
| `site/styles.css` | Layout, and the light and dark colors |
| `site/auth.js` | Signing in and out, and choosing which screen to show |
| `site/firebase-config.js` | Which Firebase project the app uses |
| `site/sync.js` | Saving to the account, and listening for changes from any device |
| `site/waiting.js` | Remembering changes that haven't synced, and ones that were refused |
| `site/script.js` | The form, calculations and drawing the page, in labeled sections |
| `firestore.rules` | Who can read, add and delete workouts in the database |
| `tests/` | Automated tests, and the local server they use |
| `firebase.json` | Settings for the emulators and access rules |
| `netlify.toml` | Tells Netlify to publish only the `site` folder |
| `TESTING.md` | Checklist for testing the page by hand |

## Ideas for later

- Viewing past weeks
- Progress for each exercise
- Editing entries
