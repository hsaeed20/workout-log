// Keeps the log matched with the signed-in Account's Entries in the database.

import { openWaitingList } from "./waiting.js";

// How long another tab gets to hand its new change to the database's queue, before this one checks on it.
const OTHER_TAB_DELAY_MS = 2000;

// Marks an Account whose whole log is saved on this device, followed by its ID.
const LOADED_KEY = "workout-log-loaded-";

// Returns whether this device has fully loaded the Account's log before.
function hasLoadedBefore(accountId) {
  try {
    return localStorage.getItem(LOADED_KEY + accountId) !== null;
  } catch {
    return false;
  }
}

// Remembers that this device has the Account's whole log.
function rememberLoaded(accountId) {
  try {
    localStorage.setItem(LOADED_KEY + accountId, "yes");
  } catch (error) {
    console.error(error); // the log still works, it just shows "Loading" longer next time
  }
}

// Starts listening for an Account's Entries. onEntries gets the list each time it changes on any
// device, and whether it has fully loaded. onStatus gets how many changes are unsynced, and the
// connection: "online", "offline" or "connecting". onRefused gets the changes the database refused.
// onStopped runs if the database ends the connection for good.
// Returns the ways to change the list, and stop() to end it.
export function startSync({ database, firestore }, accountId, { onEntries, onStatus, onRefused, onStopped }) {
  const { collection, deleteDoc, doc, getDocsFromCache, onSnapshot, setDoc, waitForPendingWrites } = firestore;
  const saved = collection(database, "users", accountId, "entries");
  let hasLoaded = hasLoadedBefore(accountId);
  let isFirst = true;
  let isStopped = false;
  let hasAnswered = false; // whether the database has answered since the page opened
  let isReachable = false;

  // Reports the count and the connection.
  function reportStatus() {
    if (isStopped) return; // the Account has signed out
    let connection = "online";
    if (!isReachable) connection = hasAnswered ? "offline" : "connecting";
    if (!navigator.onLine) connection = "offline";
    onStatus(changes.waiting().length, connection);
  }

  // Reports the refused changes, then the status, because its wording depends on them.
  function reportRefused() {
    if (!isStopped) onRefused(changes.refused().map(([, change]) => change));
    reportStatus();
  }

  // Forgets an accepted change, or keeps a refused one so it can be shown.
  function finish(id, isAccepted) {
    if (isAccepted) changes.remove(id);
    else changes.refuse(id);
    reportRefused();
  }

  // Records a change and sends it, then finishes it once the database accepts or refuses it.
  async function track(change, send) {
    const id = changes.add(change);
    reportStatus();
    try {
      await send();
    } catch (error) {
      finish(id, false);
      throw error;
    }
    finish(id, true);
  }

  // Finishes changes made by an earlier page or another tab. Only the page that made a change is told the
  // answer, so this waits until everything queued here is handled, then checks whether each one was kept.
  async function finishEarlier(ids) {
    let savedIds;
    try {
      await waitForPendingWrites(database);
      savedIds = new Set((await getDocsFromCache(saved)).docs.map((item) => item.id));
    } catch (error) {
      console.error(error); // such as signing out first. They're still recorded, so the next page checks again.
      return;
    }
    if (isStopped) return;
    for (const [id, { type, entry }] of changes.waiting()) {
      if (!ids.includes(id)) continue;
      finish(id, savedIds.has(entry.id) === (type === "add"));
    }
  }

  // The tab that made a change may close before it syncs, so this one watches it too.
  const changes = openWaitingList(accountId, (savedId) => {
    reportRefused();
    if (savedId) setTimeout(() => finishEarlier([savedId]), OTHER_TAB_DELAY_MS);
  });
  const leftOver = changes.waiting().map(([id]) => id);

  window.addEventListener("online", reportStatus);
  window.addEventListener("offline", reportStatus);
  reportRefused();

  // The first list comes from this device, and may be only part of the log if it never fully loaded
  // here. Metadata changes are needed to hear when the database answers.
  const stopListening = onSnapshot(saved, { includeMetadataChanges: true }, (snapshot) => {
    isReachable = !snapshot.metadata.fromCache;
    hasAnswered ||= isReachable;
    reportStatus();
    const justLoaded = !hasLoaded && !snapshot.metadata.fromCache;
    if (!isFirst && !justLoaded && snapshot.docChanges().length === 0) return;
    if (isFirst) finishEarlier(leftOver); // the database is now open for this Account
    isFirst = false;
    if (justLoaded) {
      hasLoaded = true;
      rememberLoaded(accountId);
    }
    onEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })), hasLoaded);
  }, onStopped);

  // Both show on this device right away, and finish once the database accepts the change.
  return {
    add(entry) {
      const id = crypto.randomUUID();
      const data = { ...entry, loggedAt: Date.now() };
      return track({ type: "add", entry: { id, ...data } }, () => setDoc(doc(saved, id), data));
    },
    remove: (entry) => track({ type: "delete", entry }, () => deleteDoc(doc(saved, entry.id))),
    dismissRefused() {
      for (const [id] of changes.refused()) changes.remove(id);
      reportRefused();
    },
    stop() {
      isStopped = true;
      stopListening();
      changes.stop();
      window.removeEventListener("online", reportStatus);
      window.removeEventListener("offline", reportStatus);
    },
  };
}
