# Manual test cases

Run `npm test` first. It covers signing in and out, adding, deleting, reloading, syncing,
logging offline, refused changes, weekly progress and the access rules automatically. This checklist covers the rest, and is good for quick checks by hand.

Run these in the browser before committing a change. Tick each box as it passes,
then clear the ticks before the next run.

Start the app with `npm start`, open http://localhost:4173 and sign in as a made-up user.
If you're still signed in from before a restart, sign out first. That user was erased, so nothing would sync.

**Base entry:** Squat, today, 3 sets, no target, 8 reps, 135 lb.
Start from the base entry and change only what the test says. The form clears after
each add, and the button pauses for 2 seconds.

## Adding and deleting
- [ ] 1. Add the base entry → appears in the list; form clears but keeps the date
- [ ] 2. Double-click Add Exercise → only one entry is added
- [ ] 3. Add three exercises, delete the middle one → only that one disappears
- [ ] 4. Delete every entry → "No exercises logged this week."
- [ ] 5. Delete an entry, then add it again → accepted
- [ ] 6. Add one for Monday, then one for today → today's is listed first (skip on Mondays)
- [ ] 7. Tab to a Delete button and press Enter → one entry is deleted and the next Delete button is selected

## Repeated entries
- [ ] 8. Add the base entry twice, 2+ seconds apart → both appear
- [ ] 9. Delete one of the two → the other stays

## Limits
- [ ] 10. Sets: 1 and 6 accepted; 0, 7 and empty blocked
- [ ] 11. Reps: 1 and 20 accepted; 0, 21, 02 and 1e1 blocked
- [ ] 12. Weight: 0 and 1500 accepted; -5, 132.5, 1501, 1e2 and empty blocked
- [ ] 13. Date: this Monday and today accepted; last Sunday and tomorrow blocked
- [ ] 14. Exercise: `Pull up` and `21s curl` accepted; `Pull-up`, `123` and spaces only blocked

## Target reps (target 8-12)
- [ ] 15. 7 reps → Below
- [ ] 16. 8 reps, then 12 reps → Hit both times
- [ ] 17. 13 reps → Above

## Page left open overnight
To fake this, fill in the base entry, then paste this into the browser console
(not on a Monday, because yesterday would be in a locked week):
`const y = new Date(); y.setDate(y.getDate() - 1); lastSeenDay = dateInput.value = formatDate(y);`
- [ ] 18. Click back into the page → date changes to today, with an "It's a new day" message
- [ ] 19. Add the entry → it is saved under today, not yesterday

## Saving
- [ ] 20. Add two entries, then refresh → both are still there
- [ ] 21. Delete one, then refresh → it stays deleted
- [ ] 22. Quit the browser and reopen the page → entries are still there
- [ ] 23. Open the page in two tabs and add an entry in each → both tabs show both entries

## Syncing
Use a normal and a private window side by side. In the private one, pick the same made-up
user from the list, so both open the same account.
- [ ] 24. Add an entry in one window → it appears in the other without a refresh, and weekly progress matches
- [ ] 25. Delete it in the other window → it disappears from both
- [ ] 26. Half fill in the form, sign out, then sign in as a new user → the log and the form are empty

## Offline
Open the developer tools (Option-Command-I), then use the dropdown in the **Network** tab: "Offline" to disconnect
and "No throttling" to reconnect. Keep the panel open, because closing it reconnects. It affects only that tab.
Don't refresh while offline.
- [ ] 27. Go offline → "You're offline. Nothing is waiting to sync."
- [ ] 28. Add one entry and delete another → the list changes right away, with "2 changes waiting for a connection."
- [ ] 29. Reconnect → "Everything is synced." within about a minute
- [ ] 30. Go offline, add an entry, quit the browser, reopen the page → the entry is there and syncs
- [ ] 31. Run `document.querySelector("#entry-form").noValidate = true` in the console, then add a weight of -5 → a red box says it was not added; Dismiss removes it (refresh afterward)
- [ ] 32. Turn on VoiceOver (Command-F5), then add an entry → "Added" and the sync status are read aloud, without cutting off what is being read

## Weekly progress
- [ ] 33. Add two exercises on the same day → the count goes up by 1, not 2
- [ ] 34. Add one on a different day → the count goes up by 1 and that day shows Done
- [ ] 35. Delete a day's only entry → the count goes down; Wednesday and Sunday go back to Rest
- [ ] 36. Train more than 5 days → the count goes past the goal, such as "6 of 5 days"

## Clicking a day
- [ ] 37. Click Monday → the form's date changes to Monday and Monday is highlighted
- [ ] 38. Change the date by hand → the highlight moves to that day
- [ ] 39. Click a day, add an exercise → it is saved under that day, and the day stays selected
- [ ] 40. Future days can't be clicked (skip on Sundays)

## Leaving and coming back
- [ ] 41. Click Monday, go to another website in the same tab, press Back → the date and the highlighted day match
- [ ] 42. Type 02 for reps, leave and press Back, fill in the rest → 02 is still blocked
- [ ] 43. Select a day button with Tab, then add an entry in a second tab → the day button stays selected in the first

## Date box
- [ ] 44. Click the calendar icon → the calendar opens under the Date box, on the right side

## Target reps menu
- [ ] 45. Click Target Reps → the menu opens below the field, not over it; picking a range closes it

## Buttons
- [ ] 46. Add Exercise is green and grays out for 2 seconds after an add; Delete turns red when pointed at

## Entry layout
- [ ] 47. Each entry shows the name in bold with the details below; a weight of 0 shows as "bodyweight"

## Exercise suggestions
- [ ] 48. Click the empty Exercise box → no list; type "curl" → matches appear below the box; picking one fills it
- [ ] 49. Type a name that isn't suggested, such as `Sled push` → it can still be added

## Light and dark
- [ ] 50. With the page open, switch System Settings → Appearance between Light and Dark → the page follows without a refresh, and everything is readable in both
- [ ] 51. Click the sun or moon button → the theme switches; refresh → it stays that way
- [ ] 52. Click it again → back to the Mac's theme, and the page follows the Mac's setting again

## Backup
- [ ] 53. Click Download Backup → a file with today's date appears in Downloads
- [ ] 54. With no workouts saved, Download Backup is grayed out; click it → "A backup cannot be made with empty entries." and no file; add one → it works

## Signing in
- [ ] 55. Open the page signed out → the explanation and Google button show, and the log doesn't
- [ ] 56. Sign in → the log shows, with "Signed in as" and the email; refresh → still signed in
- [ ] 57. Open a second tab, then sign out in the first → both tabs show the signed-out screen
- [ ] 58. Close the Google window without finishing → within about 10 seconds, a message says it closed before you finished
- [ ] 59. Block pop-ups for the site and click the button → a message says to allow them
- [ ] 60. Turn on VoiceOver (Command-F5), sign in and out using only the keyboard → "Signed in as" and "You're signed out" are read aloud

## The real project
Before a release, stop `npm start`, run `npm run start:real` and use your real Google account.
Workouts added here are kept, so delete the test ones afterward.
- [ ] 61. Sign in → "Signed in as" and your email show
- [ ] 62. Sign in with the same account in a second browser, add an entry in one → it appears in the other without a refresh; delete it → it disappears from both

## Known issues
- Typing `1.` for reps is saved as 1 (harmless)
- The page can't be opened or refreshed without a connection, until #7
- Workouts stay on the device after signing out, until #8
- If an entry is saved, the connection drops before the app hears back, and another device deletes it first, it comes back. Delete it again
- If a sign-in stops working, the status says changes are "waiting for a connection" instead of asking to sign in again
