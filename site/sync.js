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

// Starts syncing an Account's Entries, and returns the ways to change them.
// - onEntries: the list, and whether it has fully loaded
// - onStatus: how many changes are unsynced, the connection ("online", "offline", "connecting" or
//   "stopped"), and the refused changes
// - onStopped: the database ended the connection for good
export function startSync({ database, firestore }, accountId, { onEntries, onStatus, onStopped }) {
  const { collection, deleteDoc, doc, getDocsFromCache, onSnapshot, setDoc, waitForPendingWrites } = firestore;
  const saved = collection(database, "users", accountId, "entries");
  let hasLoaded = hasLoadedBefore(accountId);
  let isFirst = true;
  let isStopped = false;
  let hasAnswered = false; // whether the database has answered since the page opened
  let isReachable = false;
  let hasEnded = false; // whether the database ended the connection for good

  // Reports the count, the connection and the refused changes.
  function reportStatus() {
    if (isStopped) return; // the Account has signed out
    let connection = "online";
    if (!isReachable) connection = hasAnswered ? "offline" : "connecting";
    if (!navigator.onLine) connection = "offline";
    if (hasEnded) connection = "stopped";
    onStatus(changes.waiting().length, connection, changes.refused().map(([, change]) => change));
  }

  // Forgets an accepted change, or keeps a refused one so it can be shown.
  function finish(id, isAccepted) {
    if (isAccepted) changes.remove(id);
    else changes.refuse(id);
    reportStatus();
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

  // Finishes additions the database has confirmed, without waiting for the rest. Otherwise, one that
  // another device then deletes would look refused.
  function finishConfirmed(snapshot) {
    const confirmed = new Set(snapshot.docs.filter((item) => !item.metadata.hasPendingWrites).map((item) => item.id));
    for (const [id, { type, entry }] of changes.waiting()) {
      if (type === "add" && confirmed.has(entry.id)) finish(id, true);
    }
  }

  // The tab that made a change may close before it syncs, so this one watches it too.
  const changes = openWaitingList(accountId, (savedId) => {
    reportStatus();
    if (savedId) setTimeout(() => finishEarlier([savedId]), OTHER_TAB_DELAY_MS);
  });
  const leftOver = changes.waiting().map(([id]) => id);

  window.addEventListener("online", reportStatus);
  window.addEventListener("offline", reportStatus);
  reportStatus();

  // The first list comes from this device, and may be only part of the log if it never fully loaded
  // here. Metadata changes are needed to hear when the database answers.
  const stopListening = onSnapshot(saved, { includeMetadataChanges: true }, (snapshot) => {
    isReachable = !snapshot.metadata.fromCache;
    hasAnswered ||= isReachable;
    finishConfirmed(snapshot);
    reportStatus();
    const justLoaded = !hasLoaded && isReachable;
    if (!isFirst && !justLoaded && snapshot.docChanges().length === 0) return;
    if (isFirst) finishEarlier(leftOver); // the database is now open for this Account
    isFirst = false;
    if (justLoaded) {
      hasLoaded = true;
      rememberLoaded(accountId);
    }
    onEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })), hasLoaded);
  }, (error) => {
    hasEnded = true;
    if (isFirst) finishEarlier(leftOver);
    reportStatus();
    onStopped(error);
  });

  return {
    // Adds an Entry. It shows on this device right away.
    add(entry) {
      const id = crypto.randomUUID();
      const data = { ...entry, loggedAt: Date.now() };
      return track({ type: "add", entry: { id, ...data } }, () => setDoc(doc(saved, id), data));
    },
    // Deletes an Entry, unless that is already waiting, such as after a double click.
    async remove(entry) {
      if (changes.waiting().some(([, { type, entry: { id } }]) => type === "delete" && id === entry.id)) return;
      await track({ type: "delete", entry }, () => deleteDoc(doc(saved, entry.id)));
    },
    // Forgets the refused changes, once the person has seen them.
    dismissRefused() {
      for (const [id] of changes.refused()) changes.remove(id);
      reportStatus();
    },
    // Ends syncing, such as when the Account signs out.
    stop() {
      isStopped = true;
      stopListening();
      changes.stop();
      window.removeEventListener("online", reportStatus);
      window.removeEventListener("offline", reportStatus);
    },
  };
}
