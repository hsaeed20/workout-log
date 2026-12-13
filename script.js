const form = document.querySelector("#entry-form");
const statusMessage = document.querySelector("#status");
const addButton = form.querySelector("button");
const entryList = document.querySelector("#entry-list");
const emptyMessage = document.querySelector("#empty-message");
const ADD_COOLDOWN_MS = 2000;

// Every exercise added so far. Cleared by a refresh until saving is built in step 4.
let entries = [];

// Uses local date parts. toISOString() uses UTC, which can be tomorrow's date.
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Returns the Monday of the week that contains the given date.
function getWeekStart(date) {
  const daysSinceMonday = (date.getDay() + 6) % 7; // getDay(): Sunday is 0
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday);
}

// Turns "2026-12-12" into a local date.
function parseDate(dateText) {
  const [year, month, day] = dateText.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// Only Monday of the current week up to today can be chosen.
function updateDateLimits(today = new Date()) {
  form.elements.date.min = formatDate(getWeekStart(today));
  form.elements.date.max = formatDate(today);
}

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

for (const input of [form.elements.sets, form.elements.reps, form.elements.weight]) {
  input.addEventListener("input", () => input.setCustomValidity(checkTypedNumber(input.value)));
}

const dateInput = form.elements.date;
dateInput.addEventListener("invalid", () => {
  if (dateInput.validity.rangeUnderflow) {
    dateInput.setCustomValidity("Past weeks are locked. Choose a date in the current week.");
  } else if (dateInput.validity.rangeOverflow) {
    dateInput.setCustomValidity("You can't log a workout for a future day.");
  }
});
dateInput.addEventListener("input", () => dateInput.setCustomValidity(""));

// The day the page last knew about. If it differs from the real date, midnight has passed.
let lastSeenDay = formatDate(new Date());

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

// Disabling the button also blocks submitting with the Enter key.
function startCooldown() {
  addButton.disabled = true;
  setTimeout(() => {
    addButton.disabled = false;
  }, ADD_COOLDOWN_MS);
}

// Two dates are in the same week when their weeks start on the same Monday.
function isInCurrentWeek(dateText) {
  const entryMonday = formatDate(getWeekStart(parseDate(dateText)));
  return entryMonday === formatDate(getWeekStart(new Date()));
}

// Compares the reps done with the target range, e.g. 7 reps against "8-12" is below.
function describeTarget(entry) {
  if (!entry.target) return "";
  const [low, high] = entry.target.split("-").map(Number);
  let result = "Hit";
  if (entry.reps < low) result = "Below";
  if (entry.reps > high) result = "Above";
  return ` (Target ${entry.target}: ${result})`;
}

// Turns "2026-12-12" into "Sat, Dec 12".
function formatDayLabel(dateText) {
  return parseDate(dateText).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
}

function describeEntry(entry) {
  return `${formatDayLabel(entry.date)}: ${entry.exercise}, ${entry.sets} x ${entry.reps} at ${entry.weight} lb${describeTarget(entry)}`;
}

function addEntry(entry) {
  entries.push({ id: Date.now(), ...entry });
  render();
}

function deleteEntry(id) {
  checkForNewDay(); // run first, so its message can't replace the one set below
  const entry = entries.find((item) => item.id === id);
  if (!isInCurrentWeek(entry.date)) {
    statusMessage.textContent = "Past weeks are locked, so this exercise can't be deleted.";
    render();
    return;
  }
  entries = entries.filter((item) => item.id !== id);
  statusMessage.textContent = `Deleted: ${describeEntry(entry)}`;
  render();
}

// Redrawing the list removes the focused button, so keyboard users would lose their place.
// Moves to the next Delete button, or the last one, or the form if the list is empty.
function focusAfterDelete(index) {
  const buttons = entryList.querySelectorAll("button");
  const next = buttons[index] ?? buttons[buttons.length - 1] ?? form.elements.exercise;
  next.focus();
}

// Rebuilds the whole list from the entries array, so the page always matches the data.
function render() {
  const visible = entries
    .filter((entry) => isInCurrentWeek(entry.date))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  emptyMessage.hidden = visible.length > 0;
  entryList.replaceChildren(...visible.map((entry, index) => {
    const item = document.createElement("li");
    const text = document.createElement("span");
    const deleteButton = document.createElement("button");

    text.textContent = describeEntry(entry);
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", `Delete ${describeEntry(entry)}`);
    deleteButton.addEventListener("click", () => {
      deleteEntry(entry.id);
      focusAfterDelete(index);
    });
    // Holding Enter repeats the key press, which would delete one exercise after another.
    deleteButton.addEventListener("keydown", (event) => {
      if (event.repeat) event.preventDefault();
    });

    item.append(text, deleteButton);
    return item;
  }));
}

// Clears everything except the date, ready for the next exercise.
function clearForm() {
  for (const name of ["exercise", "sets", "target", "reps", "weight"]) {
    form.elements[name].value = "";
  }
  form.elements.exercise.focus();
}

// The browser only fires "submit" when every field passes its HTML rules.
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = readForm();

  addEntry(entry);
  statusMessage.textContent = `Added: ${describeEntry(entry)}`;
  clearForm();
  startCooldown();
});

// Removes an old "Added" message when a new submit is blocked.
form.addEventListener("invalid", () => {
  statusMessage.textContent = "";
}, true);

updateDateLimits();
dateInput.value = formatDate(new Date());
render();
