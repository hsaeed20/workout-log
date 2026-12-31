// Remembers each Unsynced change on this device, so it can be counted and described after a reload.
// Refused changes are kept too, until the person dismisses them.
// Each has its own storage key, so tabs can't overwrite each other's.

const WAITING_KEY = "workout-log-waiting/";

// Opens an Account's list. onChange runs when another tab changes it, with the ID of the change it saved, if any.
export function openWaitingList(accountId, onChange) {
  const prefix = `${WAITING_KEY}${accountId}/`;
  const changes = new Map();

  // Reads what is already saved.
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) changes.set(key.slice(prefix.length), JSON.parse(localStorage.getItem(key)));
    }
  } catch (error) {
    console.error(error);
  }

  // Matches the list when another tab adds or removes a change.
  function followOtherTabs(event) {
    if (!event.key?.startsWith(prefix)) return;
    const id = event.key.slice(prefix.length);
    if (event.newValue === null) {
      changes.delete(id);
      onChange(null);
    } else {
      changes.set(id, JSON.parse(event.newValue));
      onChange(id);
    }
  }
  window.addEventListener("storage", followOtherTabs);

  // Saves a change under its ID.
  function save(id, change) {
    changes.set(id, change);
    try {
      localStorage.setItem(prefix + id, JSON.stringify(change));
    } catch (error) {
      console.error(error); // still remembered until the page closes
    }
  }

  // Removes a change.
  function forget(id) {
    changes.delete(id);
    try {
      localStorage.removeItem(prefix + id);
    } catch (error) {
      console.error(error);
    }
  }

  return {
    // The changes still waiting, and the refused ones, as [ID, change] pairs.
    waiting: () => [...changes].filter(([, change]) => !change.isRefused),
    refused: () => [...changes].filter(([, change]) => change.isRefused),

    // Saves a change, such as { type: "delete", entry }, and returns its ID.
    add(change) {
      // An addition that is deleted before it syncs is meant to be gone, so that isn't a refusal.
      for (const [id, other] of changes) {
        if (change.type === "delete" && other.type === "add" && other.entry.id === change.entry.id) {
          save(id, { ...other, isDeleted: true });
        }
      }
      const id = crypto.randomUUID();
      save(id, change);
      return id;
    },

    // Keeps a refused change, so it can be shown. If its Entry was deleted anyway, there is nothing to show.
    refuse(id) {
      const change = changes.get(id);
      if (change?.isDeleted) forget(id);
      else if (change) save(id, { ...change, isRefused: true });
    },

    // Forgets a change that was accepted, or refused and dismissed.
    remove: forget,

    stop: () => window.removeEventListener("storage", followOtherTabs),
  };
}
