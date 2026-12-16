# Workout Log

A simple web page for logging strength workouts and tracking weekly progress toward a goal of 5 training days.

Built with plain HTML, CSS and JavaScript. There is nothing to install, no account and no server.

## Features

- Log an exercise with its date, sets, reps, weight in pounds and an optional target rep range
- See whether your reps were below, within or above the target
- Track the days trained this week, Monday to Sunday, and click a day to log for it
- Get suggestions from 40 common exercises while typing, or enter your own
- Download a backup of your workouts and load it again later
- Switch between light and dark themes

## Run it

The live version is at https://workout-log-mvsd.netlify.app. It's private for now, so it asks you to sign in to Netlify. Every push to `main` updates it.

To run it on your computer instead:

1. Download or clone this repo.
2. Open `index.html` in your browser.

It has been tested in Brave. Other browsers haven't been tested yet.

## Where workouts are saved

Workouts are saved only in the browser you use, through `localStorage`. They are never uploaded, and they don't sync between browsers or devices.

Clearing your browser's site data erases them, so use **Download Backup** regularly. **Load Backup** adds any missing exercises and never replaces the ones you already have.

## Good to know

- Only the current week can be changed. Past weeks are saved but locked, and aren't shown.
- Wednesday and Sunday are planned rest days, but a workout on either one still counts.
- Entries can't be edited. Delete the entry and add it again.

The weekly goal, rest days and suggested exercises are at the top of `script.js`.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page: form, progress, list and backup buttons |
| `styles.css` | Layout, and the light and dark colors |
| `script.js` | Saving, calculations and drawing the page, in labeled sections |
| `TESTING.md` | Checklist for testing the page by hand |

## Ideas for later

- Viewing past weeks
- Progress for each exercise
- Editing entries
- Syncing between devices
