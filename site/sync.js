// Keeps the log matched with the signed-in Account's Entries in the database.

// Starts listening for an Account's Entries. onEntries gets the list each time it changes on any
// device, and whether it has fully loaded. onStopped runs if the database ends the connection for good.
// Returns the ways to change the list, and stop() to end it.
export function startSync({ database, firestore }, accountId, { onEntries, onStopped }) {
  const { collection, deleteDoc, doc, onSnapshot, setDoc } = firestore;
  const saved = collection(database, "users", accountId, "entries");
  let hasLoaded = false;

  // Until the database answers, the list holds only what was added on this page. Metadata changes
  // are needed to hear when it does answer.
  const stop = onSnapshot(saved, { includeMetadataChanges: true }, (snapshot) => {
    const justLoaded = !hasLoaded && !snapshot.metadata.fromCache;
    if (!justLoaded && snapshot.docChanges().length === 0) return;
    hasLoaded ||= justLoaded;
    onEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })), hasLoaded);
  }, onStopped);

  // Both show on this device right away, and finish once the database accepts the change.
  return {
    add: (entry) => setDoc(doc(saved, crypto.randomUUID()), { ...entry, loggedAt: Date.now() }),
    remove: (id) => deleteDoc(doc(saved, id)),
    stop,
  };
}
