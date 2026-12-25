# Workout Log

A simple web page for logging strength workouts and tracking weekly progress toward a goal of 5 training days.

Built with plain HTML, CSS and JavaScript, with Google sign-in through Firebase. There is no build step and no server of our own.

**In progress:** this version adds Google sign-in, and so far it only works on your own computer with fake users. The live site still runs version 1.0, which has no sign-in.

## Features

- Sign in with Google to open your log, and sign out when you're done
- Log an exercise with its date, sets, reps, weight in pounds and an optional target rep range
- See whether your reps were below, within or above the target
- Track the days trained this week, Monday to Sunday, and click a day to log for it
- Get suggestions from 40 common exercises while typing, or enter your own
- Download a backup of your workouts and load it again later
- Switch between light and dark themes

## Run it

The live version is at https://workout-log-mvsd.netlify.app. Every push to `main` updates it.

To run it on your computer instead:

1. Download or clone this repo. You need [Node.js](https://nodejs.org) 22 or newer.
2. Run `npm install` once.
3. Run `npm start`, then open http://localhost:4173.
4. Click **Sign in with Google**, then **Add new account**, and make up a user. No real Google account is used.

Press Control-C to stop it. The fake users are erased, so you'll need to sign in again next time. You need an internet connection, because the Firebase library loads from Google.

Opening `site/index.html` directly no longer works, because browsers block sign-in code in pages opened as files.

It has been tested in Brave. Other browsers haven't been tested yet.

## Run the tests

The tests use the real page in a browser and never touch your own workouts. They sign in as fake users through the Firebase emulator, a pretend version of Google sign-in that runs on your computer.

1. Run `npm install` once.
2. Stop `npm start` if it's running, because the tests start their own copy.
3. Run `npm test`. It downloads a test browser the first time, then runs every test.

The tools `npm install` adds are only for running and testing on your computer. Only the `site` folder goes live.

## Where workouts are saved

Workouts are saved only in the browser you use, through `localStorage`. They are never uploaded, and they don't sync between browsers or devices. For now, everyone who signs in on the same browser sees the same workouts.

Clearing your browser's site data erases them, so use **Download Backup** regularly. **Load Backup** adds any missing exercises and never replaces the ones you already have.

## Good to know

- Only the current week can be changed. Past weeks are saved but locked, and aren't shown.
- Wednesday and Sunday are planned rest days, but a workout on either one still counts.
- Entries can't be edited. Delete the entry and add it again.

The weekly goal, rest days and suggested exercises are at the top of `site/script.js`.

## Files

| File | What it does |
| --- | --- |
| `site/index.html` | The page: sign-in, form, progress, list and backup buttons |
| `site/styles.css` | Layout, and the light and dark colors |
| `site/auth.js` | Signing in and out, and choosing which screen to show |
| `site/script.js` | Saving, calculations and drawing the page, in labeled sections |
| `tests/` | Automated tests, and the local server they use |
| `firebase.json` | Settings for the sign-in emulator |
| `netlify.toml` | Tells Netlify to publish only the `site` folder |
| `TESTING.md` | Checklist for testing the page by hand |

## Ideas for later

- Viewing past weeks
- Progress for each exercise
- Editing entries
- Syncing between devices
