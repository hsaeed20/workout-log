const form = document.querySelector("#entry-form");
const statusMessage = document.querySelector("#status");
const addButton = form.querySelector("button");
const ADD_COOLDOWN_MS = 2000;

// Every exercise added so far. Cleared by a refresh until saving is built in step 4.
const entries = [];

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

// Only Monday to Sunday of the current week can be chosen.
function updateDateLimits(today = new Date()) {
  const monday = getWeekStart(today);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  form.elements.date.min = formatDate(monday);
  form.elements.date.max = formatDate(sunday);
}

// Form values always arrive as text, so the numbers are converted here.
function readForm() {
  const data = new FormData(form);
  return {
    date: data.get("date"),
    exercise: data.get("exercise").trim(),
    sets: Number(data.get("sets")),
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

// Browsers treat "02" as a valid 2, so leading zeros are checked while typing.
// A plain "0" passes here. Sets and reps reject it with their own message.
for (const input of [form.elements.sets, form.elements.reps, form.elements.weight]) {
  input.addEventListener("input", () => {
    const hasLeadingZero = /^0\d/.test(input.value);
    input.setCustomValidity(hasLeadingZero ? "Numbers can't start with 0. For example, enter 2 instead of 02." : "");
  });
}

const dateInput = form.elements.date;
dateInput.addEventListener("invalid", () => {
  if (dateInput.validity.rangeUnderflow) {
    dateInput.setCustomValidity("Past weeks are locked. Choose a date in the current week.");
  } else if (dateInput.validity.rangeOverflow) {
    dateInput.setCustomValidity("Future weeks are not open yet. Choose a date in the current week.");
  }
});
dateInput.addEventListener("input", () => dateInput.setCustomValidity(""));

// Refreshes the limits when the form is used, in case the page was left open overnight.
form.addEventListener("focusin", () => updateDateLimits());

// Ignores capital letters and extra spaces, so "bench  press" matches "Bench Press".
function normalizeName(name) {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

// A duplicate matches on every field. A different weight or rep count is a new entry.
function isDuplicate(entry) {
  return entries.some((existing) =>
    existing.date === entry.date &&
    normalizeName(existing.exercise) === normalizeName(entry.exercise) &&
    existing.sets === entry.sets &&
    existing.reps === entry.reps &&
    existing.weight === entry.weight
  );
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

  if (isDuplicate(entry)) {
    statusMessage.textContent = "You already added this exercise with the same details.";
    return;
  }

  entries.push(entry);
  startCooldown();
  // Temporary: step 3 will show the entries in a list.
  statusMessage.textContent =
    `Added: ${entry.date}, ${entry.exercise}, ${entry.sets} x ${entry.reps} at ${entry.weight} lb`;
});

updateDateLimits();
dateInput.value = formatDate(new Date());
