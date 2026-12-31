// ===== 1. Settings =====

// Settings: the pause after each add, and the name the chosen theme is stored under.
const ADD_COOLDOWN_MS = 2000;
const THEME_KEY = "workout-log-theme"; // also used in index.html

// Weekly goal, and planned rest days as getDay() numbers: 0 is Sunday, 3 is Wednesday.
const WEEKLY_GOAL = 5;
const REST_DAYS = [0, 3];

// Exercises suggested while typing. Any other name can still be entered.
const MAX_SUGGESTIONS = 6;
const EXERCISES = [
  // Chest
  "Bench Press", "Incline Bench Press", "Dumbbell Bench Press", "Incline Dumbbell Press",
  "Chest Fly", "Cable Crossover", "Push Up", "Dip",
  // Back
  "Deadlift", "Pull Up", "Chin Up", "Lat Pulldown", "Barbell Row", "Dumbbell Row",
  "Seated Cable Row", "T Bar Row", "Face Pull",
  // Shoulders
  "Overhead Press", "Dumbbell Shoulder Press", "Lateral Raise", "Rear Delt Fly", "Shrug",
  // Legs
  "Squat", "Front Squat", "Leg Press", "Romanian Deadlift", "Lunge",
  "Bulgarian Split Squat", "Leg Extension", "Leg Curl", "Hip Thrust", "Calf Raise",
  // Arms
  "Barbell Curl", "Dumbbell Curl", "Hammer Curl", "Preacher Curl", "Triceps Pushdown",
  "Skull Crusher",
  // Core
  "Hanging Leg Raise", "Cable Crunch",
];


// ===== 2. Page elements and current state =====

// Parts of the page this script uses.
const form = document.querySelector("#entry-form");
const statusMessage = document.querySelector("#status");
const addButton = form.querySelector("button");
const entryList = document.querySelector("#entry-list");
const listHeading = document.querySelector("#list-heading");
const emptyMessage = document.querySelector("#empty-message");
const syncWarning = document.querySelector("#sync-warning");
const syncStatus = document.querySelector("#sync-status");
const refusedBox = document.querySelector("#refused");
const refusedList = document.querySelector("#refused-list");
const dismissButton = document.querySelector("#dismiss-button");
const progressText = document.querySelector("#progress-text");
const weekStrip = document.querySelector("#week-strip");
const downloadButton = document.querySelector("#download-button");
const dateInput = form.elements.date;
const exerciseInput = form.elements.exercise;
const suggestionList = document.querySelector("#exercise-suggestions");

// A copy of the Account's Entries, including past weeks. Only showEntries() and closeLog() change it.
let entries = [];

// False until the Account's Entries have arrived.
let hasLoaded = false;

// Adds and deletes Entries in the signed-in Account. It comes from sync.js, and is null when signed out.
let accountSync = null;

// The last Entry deleted on this page, to tell it apart from one deleted on another device.
let lastDeletedId = null;

// The day the page last knew about. If it differs from the real date, midnight has passed.
let lastSeenDay = formatDate(new Date());


// ===== 3. Dates =====

// Uses local date parts. toISOString() uses UTC, which can be tomorrow's date.
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Turns "2026-12-12" into a local date.
function parseDate(dateText) {
  const [year, month, day] = dateText.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// Turns "2026-12-12" into "Sat, Dec 12".
function formatDayLabel(dateText) {
  return parseDate(dateText).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
}

// Returns the Monday of the week that contains the given date.
function getWeekStart(date) {
  const daysSinceMonday = (date.getDay() + 6) % 7; // getDay(): Sunday is 0
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday);
}

// Two dates are in the same week when their weeks start on the same Monday.
function isInCurrentWeek(dateText) {
  const entryMonday = formatDate(getWeekStart(parseDate(dateText)));
  return entryMonday === formatDate(getWeekStart(new Date()));
}


// ===== 4. The Account's Entries =====

// Checks an entry's ID and log time. New entries have a random ID and a log time. Version 1.0 entries
// have only a number, which is also the time they were logged. Those return with #9 and #10.
function hasValidIdAndTime(entry) {
  if (typeof entry.id === "string") return entry.id !== "" && Number.isFinite(entry.loggedAt);
  return Number.isFinite(entry.id);
}

// Returns when an entry was logged, to keep the order within a day.
function getLoggedAt(entry) {
  return entry.loggedAt ?? entry.id;
}

// Checks the shape of a saved entry, not the form's limits. That way, changing a
// limit later doesn't make older workouts unreadable.
function isValidEntry(entry) {
  return entry !== null && typeof entry === "object" &&
    hasValidIdAndTime(entry) &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && formatDate(parseDate(entry.date)) === entry.date &&
    typeof entry.exercise === "string" && entry.exercise !== "" &&
    [entry.sets, entry.reps, entry.weight].every((n) => Number.isInteger(n) && n >= 0) &&
    typeof entry.target === "string" && /^(\d+-\d+)?$/.test(entry.target);
}

// Shows the red warning box about syncing.
function showSyncWarning(text) {
  syncWarning.textContent = text;
  syncWarning.hidden = false;
}

// Called by auth.js after signing in, with the Account to save to.
function openLog(sync) {
  accountSync = sync;
}

// Called by auth.js when an Account signs out or is replaced. Clears the page, so the next Account starts fresh.
function closeLog() {
  accountSync = null;
  entries = [];
  hasLoaded = false;
  statusMessage.textContent = "";
  backupStatus.textContent = "";
  syncWarning.hidden = true;
  syncStatus.textContent = "";
  showRefused([]);
  clearFields();
  dateInput.value = formatDate(new Date());
  dateInput.setCustomValidity("");
  render();
}

// Called with the list after a change on any device, and whether it has fully loaded.
function showEntries(list, isLoaded) {
  entries = list.filter(isValidEntry);
  hasLoaded = isLoaded;
  render();
}

// Describes how many changes haven't synced. After a refusal, it doesn't claim that everything synced.
function describeSync(count, connection, hasRefused) {
  const changes = `${count} ${count === 1 ? "change" : "changes"}`;
  if (connection === "stopped") return `Syncing has stopped.${count > 0 ? ` ${changes} still waiting.` : ""}`;
  if (count > 0) return connection === "online" ? `Syncing ${changes}…` : `${changes} waiting for a connection.`;
  if (connection === "online") return hasRefused ? "Nothing is waiting to sync." : "Everything is synced.";
  return connection === "offline" ? "You're offline. Nothing is waiting to sync." : "Connecting…";
}

// Called when the Unsynced changes, the refused ones or the connection change. The same text isn't
// set twice, so a screen reader doesn't repeat it.
function showSyncStatus(count, connection, refused) {
  showRefused(refused);
  const text = describeSync(count, connection, refused.length > 0);
  if (syncStatus.textContent !== text) syncStatus.textContent = text;
}

// Shows the refused changes. An unchanged list isn't redrawn, so a screen reader doesn't repeat it.
function showRefused(changes) {
  const lines = changes.map(({ type, entry }) => (
    `${type === "add" ? "Not added" : "Not deleted"}: ${describeEntry(entry)}`
  ));
  const shown = [...refusedList.children].map((item) => item.textContent);
  if (lines.join("\n") === shown.join("\n")) return;

  refusedBox.hidden = lines.length === 0;
  refusedList.replaceChildren(...lines.map((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    return item;
  }));
}

// Dismissing hides the button, so focus moves to the list heading.
dismissButton.addEventListener("click", () => {
  accountSync.dismissRefused();
  listHeading.focus();
});

// Called if the database stops sending Entries.
function showSyncStopped(error) {
  console.error(error);
  showSyncWarning("Your workouts have stopped updating. Reload the page to try again.");
}


// ===== 5. Adding and deleting exercises =====

// If a change is refused, removes the message that said it worked. The list has already gone back to
// how it was, and showRefused() shows the error.
async function clearIfRefused(change, message) {
  try {
    await change;
  } catch (error) {
    console.error(error);
    if (statusMessage.textContent === message) statusMessage.textContent = "";
  }
}

// Adds an exercise to the Account.
function addEntry(entry) {
  const message = `Added: ${describeEntry(entry)}`;
  statusMessage.textContent = message;
  clearIfRefused(accountSync.add(entry), message);
}

// Deletes one exercise, unless it belongs to a locked past week.
function deleteEntry(id) {
  checkForNewDay(); // run first, so its message can't replace the one set below
  const entry = entries.find((item) => item.id === id);
  if (!entry) return; // already gone, such as deleted on another device
  if (!isInCurrentWeek(entry.date)) {
    statusMessage.textContent = "Past weeks are locked, so this exercise can't be deleted.";
    return;
  }
  lastDeletedId = id;
  const message = `Deleted: ${describeEntry(entry)}`;
  statusMessage.textContent = message;
  clearIfRefused(accountSync.remove(entry), message);
}

// Redrawing the list removes the focused button, so this puts focus back or on the next Delete button.
// If another device deleted the exercise, it goes to the heading, so Enter can't delete a different one.
function restoreListFocus(id, index) {
  const buttons = [...entryList.querySelectorAll("button")];
  const same = buttons.find((button) => button.dataset.id === id);
  if (same) {
    same.focus({ preventScroll: true });
  } else if (id !== lastDeletedId) {
    listHeading.focus({ preventScroll: true });
  } else {
    (buttons[index] ?? buttons[buttons.length - 1] ?? form.elements.exercise).focus();
  }
}


// ===== 6. Drawing the weekly progress =====

// Returns the dates trained this week. A Set ignores repeats, so five exercises
// on one day count as one day.
function getTrainedDates() {
  return new Set(entries.map((entry) => entry.date).filter(isInCurrentWeek));
}

// Highlights the day that matches the form's date.
function markSelectedDay() {
  for (const button of weekStrip.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.date === dateInput.value));
  }
}

// Sets the form's date when a day is clicked.
function selectDay(dateText) {
  checkForNewDay(); // the week may have changed since the days were drawn
  if (dateText < dateInput.min || dateText > dateInput.max) return;

  dateInput.value = dateText;
  dateInput.setCustomValidity("");
  statusMessage.textContent = "";
  markSelectedDay();
}

// Draws "X of 5 days" and one button per day, Monday to Sunday.
function renderProgress() {
  const trainedDates = getTrainedDates();
  const today = formatDate(new Date());
  const monday = getWeekStart(new Date());
  const hadFocus = weekStrip.contains(document.activeElement);
  const focusedDate = document.activeElement.dataset.date;

  // Can go past the goal, e.g. "6 of 5 days", when a rest day is trained too.
  progressText.textContent = hasLoaded ? `${trainedDates.size} of ${WEEKLY_GOAL} days` : "Loading…";

  weekStrip.replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
    const dateText = formatDate(day);
    const box = document.createElement("li");
    const button = document.createElement("button");
    const name = document.createElement("span");
    const state = document.createElement("span");

    name.textContent = day.toLocaleDateString("en-US", { weekday: "short" });
    if (trainedDates.has(dateText)) {
      state.textContent = "Done";
      button.className = "trained";
    } else {
      state.textContent = REST_DAYS.includes(day.getDay()) ? "Rest" : "–";
    }
    if (dateText === today) box.setAttribute("aria-current", "date");

    button.type = "button";
    button.dataset.date = dateText;
    button.disabled = dateText > today;
    button.addEventListener("click", () => selectDay(dateText));

    button.append(name, state);
    box.append(button);
    return box;
  }));
  markSelectedDay();

  // Redrawing removes the focused button, so select the same day again, or today in a new week.
  if (hadFocus) {
    const sameDay = weekStrip.querySelector(`[data-date="${focusedDate}"]`);
    (sameDay ?? weekStrip.querySelector("[aria-current] button")).focus({ preventScroll: true });
  }
}


// ===== 7. Drawing the exercise list =====

// Compares the reps done with the target range, e.g. 7 reps against "8-12" is below.
function describeTarget(entry) {
  if (!entry.target) return "";
  const [low, high] = entry.target.split("-").map(Number);
  let result = "Hit";
  if (entry.reps < low) result = "Below";
  if (entry.reps > high) result = "Above";
  return ` (Target ${entry.target}: ${result})`;
}

// Describes the work done, e.g. "3 x 8 at 135 lb" or "3 x 8 at bodyweight".
function describeWork(entry) {
  const weight = entry.weight === 0 ? "bodyweight" : `${entry.weight} lb`;
  return `${entry.sets} x ${entry.reps} at ${weight}`;
}

// Describes a whole exercise in one line, for messages and screen readers.
function describeEntry(entry) {
  return `${formatDayLabel(entry.date)}: ${entry.exercise}, ${describeWork(entry)}${describeTarget(entry)}`;
}

// Rebuilds the whole list from the entries array, so the page always matches the data.
function renderEntryList() {
  const visible = entries
    .filter((entry) => isInCurrentWeek(entry.date))
    .sort((a, b) => b.date.localeCompare(a.date) || getLoggedAt(b) - getLoggedAt(a));

  const oldButtons = [...entryList.querySelectorAll("button")];
  const focusedIndex = oldButtons.indexOf(document.activeElement);
  const focusedId = oldButtons[focusedIndex]?.dataset.id;

  emptyMessage.hidden = hasLoaded && visible.length > 0;
  emptyMessage.textContent = hasLoaded ? "No exercises logged this week." : "Loading your exercises…";
  entryList.replaceChildren(...visible.map((entry) => {
    const item = document.createElement("li");
    const text = document.createElement("div");
    const name = document.createElement("strong");
    const details = document.createElement("span");
    const target = document.createElement("span");
    const deleteButton = document.createElement("button");

    // Name on the first line, details below. The target is separate so it never splits.
    text.className = "entry";
    target.className = "entry-target";
    name.textContent = entry.exercise;
    details.textContent = `${formatDayLabel(entry.date)}: ${describeWork(entry)}`;
    target.textContent = describeTarget(entry).trim();
    if (entry.target) details.append(" ", target);
    text.append(name, details);

    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", `Delete ${describeEntry(entry)}`);
    deleteButton.dataset.id = entry.id;
    deleteButton.addEventListener("click", () => deleteEntry(entry.id));
    // Holding Enter repeats the key press, which would delete one exercise after another.
    deleteButton.addEventListener("keydown", (event) => {
      if (event.repeat) event.preventDefault();
    });

    item.append(text, deleteButton);
    return item;
  }));

  if (focusedIndex !== -1) restoreListFocus(focusedId, focusedIndex);
}

// Redraws everything that depends on the saved entries.
function render() {
  renderProgress();
  renderEntryList();
  updateBackupSection();
}


// ===== 8. Form rules and error messages =====

// Only Monday of the current week up to today can be chosen.
function updateDateLimits() {
  const today = new Date();
  form.elements.date.min = formatDate(getWeekStart(today));
  form.elements.date.max = formatDate(today);
}

// Custom messages for sets and reps. "invalid" fires when a submit is blocked.
// The "input" listener below clears the message once the field is corrected.
for (const input of [form.elements.sets, form.elements.reps]) {
  input.addEventListener("invalid", () => {
    if (input.validity.valueMissing) {
      input.setCustomValidity("Please enter a valid number greater than 0.");
    } else if (input.validity.rangeUnderflow) {
      input.setCustomValidity("Only numbers greater than 0 are allowed.");
    } else if (input.validity.rangeOverflow) {
      input.setCustomValidity(`The maximum is ${input.max}.`);
    }
  });
}

// Custom message when the weight is over the limit.
form.elements.weight.addEventListener("invalid", () => {
  const { weight } = form.elements;
  if (weight.validity.rangeOverflow) {
    weight.setCustomValidity(`The maximum is ${weight.max}.`);
  }
});

// Browsers accept "02" as 2 and "1e1" as 10, so the typed text is checked too.
function checkTypedNumber(text) {
  if (/^0\d/.test(text)) {
    return "Numbers can't start with 0. For example, enter 2 instead of 02.";
  }
  if (text !== "" && !/^\d+$/.test(text)) {
    return "Enter a whole number using only the digits 0-9.";
  }
  return "";
}

// Checks the typed text after every change.
for (const input of [form.elements.sets, form.elements.reps, form.elements.weight]) {
  input.addEventListener("input", () => input.setCustomValidity(checkTypedNumber(input.value)));
}

// Custom messages for dates outside the current week or in the future.
dateInput.addEventListener("invalid", () => {
  if (dateInput.validity.rangeUnderflow) {
    dateInput.setCustomValidity("Past weeks are locked. Choose a date in the current week.");
  } else if (dateInput.validity.rangeOverflow) {
    dateInput.setCustomValidity("You can't log a workout for a future day.");
  }
});
dateInput.addEventListener("input", () => {
  dateInput.setCustomValidity("");
  markSelectedDay();
});


// ===== 9. Exercise suggestions =====

// Finds exercises where any word starts with the typed text, so "curl" finds "Leg Curl".
function findExercises(text) {
  const typed = text.trim().toLowerCase();
  if (typed === "") return [];
  return EXERCISES
    .filter((name) => ` ${name.toLowerCase()}`.includes(` ${typed}`))
    .slice(0, MAX_SUGGESTIONS);
}

// Closes the list.
function hideSuggestions() {
  suggestionList.hidden = true;
  suggestionList.replaceChildren();
  exerciseInput.setAttribute("aria-expanded", "false");
  exerciseInput.removeAttribute("aria-activedescendant");
}

// Puts the chosen exercise in the box.
function chooseSuggestion(name) {
  exerciseInput.value = name;
  hideSuggestions();
}

// Shows matches for what's typed. Nothing shows for an empty box or a name already complete.
function showSuggestions() {
  hideSuggestions();
  const names = findExercises(exerciseInput.value);
  if (names.length === 0 || (names.length === 1 && names[0] === exerciseInput.value)) return;

  suggestionList.replaceChildren(...names.map((name, index) => {
    const item = document.createElement("li");
    item.id = `suggestion-${index}`;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    item.textContent = name;
    item.addEventListener("click", () => chooseSuggestion(name));
    return item;
  }));
  suggestionList.hidden = false;
  exerciseInput.setAttribute("aria-expanded", "true");
}

// Highlights the next (1) or previous (-1) suggestion, wrapping around at the ends.
function moveSuggestion(step) {
  const items = [...suggestionList.children];
  const current = items.findIndex((item) => item.getAttribute("aria-selected") === "true");
  const start = current === -1 && step === -1 ? 0 : current;
  const next = items[(start + step + items.length) % items.length];
  items.forEach((item) => item.setAttribute("aria-selected", String(item === next)));
  exerciseInput.setAttribute("aria-activedescendant", next.id);
}

exerciseInput.addEventListener("input", showSuggestions);
exerciseInput.addEventListener("blur", hideSuggestions);

// Keeps the cursor in the box when the list is clicked. Otherwise it would close first.
suggestionList.addEventListener("mousedown", (event) => event.preventDefault());

// Arrow keys move through the list, Enter picks, Escape closes.
exerciseInput.addEventListener("keydown", (event) => {
  if (suggestionList.hidden) return;
  const selected = suggestionList.querySelector('[aria-selected="true"]');

  if (event.key === "ArrowDown") moveSuggestion(1);
  else if (event.key === "ArrowUp") moveSuggestion(-1);
  else if (event.key === "Enter" && selected) chooseSuggestion(selected.textContent);
  else if (event.key === "Escape") hideSuggestions();
  else return;
  event.preventDefault(); // stops Enter from also submitting the form
});


// ===== 10. Handling a new day =====

// Catches up when the page was left open overnight. Returns true if it changed the date box.
// A different day picked by the user is kept, unless it is no longer allowed.
function checkForNewDay() {
  const today = formatDate(new Date());
  if (today === lastSeenDay) return false;

  const wasDefaultDate = dateInput.value === lastSeenDay;
  lastSeenDay = today;
  dateInput.setCustomValidity(""); // an old "future day" error may no longer be true
  updateDateLimits();
  render();

  const isAllowed = dateInput.value >= dateInput.min && dateInput.value <= dateInput.max;
  if (isAllowed && !wasDefaultDate) return false;

  dateInput.value = today;
  markSelectedDay();
  statusMessage.textContent = `It's a new day, so the date is now ${formatDayLabel(today)}. Check it before adding.`;
  return true;
}

// Check when the user comes back to the page or moves between fields.
window.addEventListener("focus", checkForNewDay);
form.addEventListener("focusin", (event) => {
  if (event.target !== addButton) checkForNewDay();
});

// Final check before adding. Pressing Enter in a field also triggers this click.
// If the date just changed, stop this one click so the user can see the new date.
addButton.addEventListener("click", (event) => {
  if (checkForNewDay()) event.preventDefault();
});


// ===== 11. Submitting the form =====

// Form values always arrive as text, so the numbers are converted here.
function readForm() {
  const data = new FormData(form);
  return {
    date: data.get("date"),
    exercise: data.get("exercise").trim(),
    sets: Number(data.get("sets")),
    target: data.get("target"), // "8-12", or "" for no target
    reps: Number(data.get("reps")),
    weight: Number(data.get("weight")),
  };
}

// Clears everything except the date, including any error left on a field.
function clearFields() {
  for (const name of ["exercise", "sets", "target", "reps", "weight"]) {
    form.elements[name].value = "";
    form.elements[name].setCustomValidity("");
  }
  hideSuggestions();
}

// Gets the form ready for the next exercise.
function clearForm() {
  clearFields();
  form.elements.exercise.focus();
}

// Disabling the button also blocks submitting with the Enter key.
function startCooldown() {
  addButton.disabled = true;
  setTimeout(() => {
    addButton.disabled = false;
  }, ADD_COOLDOWN_MS);
}

// The browser only fires "submit" when every field passes its HTML rules.
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = readForm();

  addEntry(entry);
  clearForm();
  startCooldown();
});

// Removes an old "Added" message when a new submit is blocked.
form.addEventListener("invalid", () => {
  statusMessage.textContent = "";
}, true);


// ===== 12. Light and dark theme =====

const themeButton = document.querySelector("#theme-button");
const macIsDark = window.matchMedia("(prefers-color-scheme: dark)");

// Returns "light" or "dark": the chosen theme, or the Mac's if none is chosen.
function getTheme() {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return macIsDark.matches ? "dark" : "light";
}

// Updates the button's icon and label to the theme it switches to.
function updateThemeButton() {
  const next = getTheme() === "dark" ? "light" : "dark";
  themeButton.dataset.next = next;
  themeButton.title = `Switch to ${next} mode`;
  themeButton.setAttribute("aria-label", themeButton.title);
}

// Switches theme and remembers it. Switching back to the Mac's own theme clears the
// choice, so the page follows the Mac again.
function toggleTheme() {
  const next = themeButton.dataset.next; // set by updateThemeButton()
  const choice = next === (macIsDark.matches ? "dark" : "light") ? "" : next;
  document.documentElement.dataset.theme = choice;
  updateThemeButton();
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch (error) {
    console.error(error); // the theme still changes, it just won't be remembered
  }
}

themeButton.addEventListener("click", toggleTheme);
macIsDark.addEventListener("change", updateThemeButton);

// Keeps other open tabs on the same theme.
window.addEventListener("storage", (event) => {
  if (event.key !== THEME_KEY && event.key !== null) return;
  document.documentElement.dataset.theme = event.newValue ?? "";
  updateThemeButton();
});


// ===== 13. Backup =====

const backupStatus = document.querySelector("#backup-status");
const backupCount = document.querySelector("#backup-count");

// Turns 1 into "1 exercise" and 3 into "3 exercises".
function countExercises(count) {
  return `${count} ${count === 1 ? "exercise" : "exercises"}`;
}

// Says how many exercises a backup would hold, including ones the list above doesn't show.
// Example: "15 exercises saved, 12 from other weeks (not shown above)."
function describeSaved(list) {
  const otherWeeks = list.filter((entry) => !isInCurrentWeek(entry.date)).length;
  const hidden = otherWeeks > 0 ? `, ${otherWeeks} from other weeks (not shown above)` : "";
  return `${countExercises(list.length)} saved${hidden}.`;
}

// Updates the saved count, and grays out Download Backup when the log is empty or loading. The button
// can still be clicked, so it can say why.
function updateBackupSection() {
  backupCount.textContent = hasLoaded ? describeSaved(entries) : "";
  const isEmpty = String(!hasLoaded || entries.length === 0);
  if (downloadButton.getAttribute("aria-disabled") === isEmpty) return;
  downloadButton.setAttribute("aria-disabled", isEmpty);
  backupStatus.textContent = ""; // the old message no longer applies
}

// Downloads every saved exercise, including past weeks, as one file.
function downloadBackup() {
  if (!hasLoaded || entries.length === 0) {
    backupStatus.textContent = hasLoaded
      ? "A backup cannot be made with empty entries."
      : "Your workouts are still loading. Try again in a moment.";
    return;
  }

  // A web page saves a file by clicking a temporary download link.
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" }));
  link.download = `workout-log-backup-${formatDate(new Date())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000); // frees the memory once it's saved
  backupStatus.textContent = `Download started with ${countExercises(entries.length)}.`;
}

downloadButton.addEventListener("click", downloadBackup);


// ===== 14. Start the page =====

// Runs once when the page opens: set today's date and draw the empty log.
updateDateLimits();
dateInput.value = formatDate(new Date());
updateThemeButton();
render();

// After the Back button, the browser refills the form without telling this script.
// Recheck what it filled in and highlight the matching day.
window.addEventListener("pageshow", () => {
  checkForNewDay();
  if (dateInput.value < dateInput.min || dateInput.value > dateInput.max) {
    dateInput.value = formatDate(new Date());
  }
  for (const input of [form.elements.sets, form.elements.reps, form.elements.weight]) {
    input.setCustomValidity(checkTypedNumber(input.value));
  }
  markSelectedDay();
});
