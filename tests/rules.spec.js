import { test } from "@playwright/test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";

// These tests call the database directly, as an attacker could, instead of using the page.
// They check firestore.rules, which the emulator loads when it starts.

const ENTRY = {
  date: "2026-12-17", exercise: "Squat", sets: 3, target: "", reps: 8, weight: 135,
  loggedAt: Date.parse("2026-12-17T10:00:00-06:00"),
};

let database;
test.beforeAll(async () => {
  database = await initializeTestEnvironment({
    projectId: "demo-workout-log",
    firestore: { host: "127.0.0.1", port: 8080 },
  });
});
test.afterAll(() => database.cleanup());

// Connects to the database as a new Account. Each has its own ID, because every test shares one emulator.
function openAccount() {
  const id = crypto.randomUUID();
  return { id, db: database.authenticatedContext(id).firestore() };
}

// Where an Account's Entries are, and where one of them is.
const entriesOf = (db, accountId) => collection(db, "users", accountId, "entries");
const entryOf = (db, accountId, entryId = "entry-1") => doc(db, "users", accountId, "entries", entryId);

test("an Account can add and read its own Entries", async () => {
  const { id, db } = openAccount();

  await assertSucceeds(setDoc(entryOf(db, id), ENTRY));
  await assertSucceeds(getDocs(entriesOf(db, id)));
});

test("an Account can delete its own Entry, even if another device already did", async () => {
  const { id, db } = openAccount();
  await setDoc(entryOf(db, id), ENTRY);

  await assertSucceeds(deleteDoc(entryOf(db, id)));
  await assertSucceeds(deleteDoc(entryOf(db, id)));
});

// Tries every way in to an Account's Entries, and expects each to be refused.
async function expectNoAccess(db, accountId) {
  await assertFails(getDoc(entryOf(db, accountId)));
  await assertFails(getDocs(entriesOf(db, accountId)));
  await assertFails(getDocs(collectionGroup(db, "entries"))); // every Account's Entries at once
  await assertFails(setDoc(entryOf(db, accountId, "entry-2"), ENTRY));
  await assertFails(deleteDoc(entryOf(db, accountId)));
}

test("another Account can't read, add or delete Entries", async () => {
  const owner = openAccount();
  await setDoc(entryOf(owner.db, owner.id), ENTRY);

  await expectNoAccess(openAccount().db, owner.id);
});

test("a signed-out visitor can't read, add or delete Entries", async () => {
  const owner = openAccount();
  await setDoc(entryOf(owner.db, owner.id), ENTRY);

  await expectNoAccess(database.unauthenticatedContext().firestore(), owner.id);
});

test("an Entry can't be updated, even by its own Account", async () => {
  const { id, db } = openAccount();
  await setDoc(entryOf(db, id), ENTRY);

  await assertFails(updateDoc(entryOf(db, id), { reps: 9 }));
  await assertFails(setDoc(entryOf(db, id), { ...ENTRY, reps: 9 }));
});

test("an identical Entry can be sent again, but only by its own Account", async () => {
  const { id, db } = openAccount();
  await setDoc(entryOf(db, id), ENTRY);

  await assertSucceeds(setDoc(entryOf(db, id), ENTRY));
  await assertFails(setDoc(entryOf(openAccount().db, id), ENTRY));
  await assertFails(setDoc(entryOf(database.unauthenticatedContext().firestore(), id), ENTRY));
});

test("sending an Entry again with any field changed, added or missing is refused", async () => {
  const { id, db } = openAccount();
  await setDoc(entryOf(db, id), ENTRY);

  const changes = {
    date: "2026-12-16", exercise: "Lunge", sets: 4, target: "8-12", reps: 9, weight: 140,
    loggedAt: ENTRY.loggedAt + 1, note: "an extra field",
  };
  for (const [field, value] of Object.entries(changes)) {
    await test.step(`with a different ${field}`, () => assertFails(setDoc(entryOf(db, id), { ...ENTRY, [field]: value })));
  }
  const { target: _, ...rest } = ENTRY;
  await assertFails(setDoc(entryOf(db, id), rest));
});

test("an Entry in a Locked week can be added and deleted", async () => {
  const { id, db } = openAccount();

  await assertSucceeds(setDoc(entryOf(db, id), { ...ENTRY, date: "2020-02-29" }));
  await assertSucceeds(deleteDoc(entryOf(db, id)));
});

test("the form's limits aren't checked, so Entries stay valid if a limit changes", async () => {
  const { id, db } = openAccount();

  await assertSucceeds(setDoc(entryOf(db, id, "at-zero"), { ...ENTRY, sets: 0, reps: 0, weight: 0 }));
  await assertSucceeds(setDoc(entryOf(db, id, "over"), {
    ...ENTRY, exercise: "Pull-up", sets: 99, target: "8-12", reps: 500, weight: 9000,
  }));
});

test("a badly shaped Entry is refused", async () => {
  const { id, db } = openAccount();
  const changes = [
    { date: "Dec 17, 2026" }, { date: "2026-13-01" }, { date: "2026-12-32" }, { date: "2026-02-31" }, { date: 20261217 },
    { exercise: "" }, { exercise: 5 },
    { sets: -1 }, { sets: 2.5 }, { sets: "3" }, { reps: -1 }, { reps: 2.5 }, { reps: "8" },
    { weight: -5 }, { weight: 132.5 }, { weight: "135" },
    { target: "8" }, { target: "8 to 12" }, { target: null },
    { loggedAt: "today" }, { loggedAt: null },
    { note: "an extra field" },
  ];
  for (const change of changes) {
    await test.step(`with ${JSON.stringify(change)}`, () => assertFails(setDoc(entryOf(db, id), { ...ENTRY, ...change })));
  }
  for (const missing of Object.keys(ENTRY)) {
    const { [missing]: _, ...rest } = ENTRY;
    await test.step(`without ${missing}`, () => assertFails(setDoc(entryOf(db, id), rest)));
  }
});
