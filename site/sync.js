// Keeps the log matched with the signed-in Account's Entries in the database.

// Starts listening for an Account's Entries. onEntries gets the whole list each time it changes
// on any device. onStopped runs if the database ends the connection for good.
// Returns the ways to change the list, and stop() to end it.
export function startSync({ database, firestore }, accountId, { onEntries, onStopped }) {
  const { collection, deleteDoc, doc, onSnapshot, setDoc } = firestore;
  const saved = collection(database, "users", accountId, "entries");
  let hasLoaded = false;

  // The first list can be empty only because the database hasn't answered yet, so that one is
  // skipped. Metadata changes are needed to hear when it does answer.
  const stop = onSnapshot(saved, { includeMetadataChanges: true }, (snapshot) => {
    const isWaiting = snapshot.metadata.fromCache && snapshot.empty;
    const isUnchanged = snapshot.docChanges().length === 0;
    if (hasLoaded ? isUnchanged : isWaiting) return;
    hasLoaded = true;
    onEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, onStopped);

  // Both show on this device right away, and finish once the database accepts the change.
  return {
    add: (entry) => setDoc(doc(saved, crypto.randomUUID()), { ...entry, loggedAt: Date.now() }),
    remove: (id) => deleteDoc(doc(saved, id)),
    stop,
  };
}
