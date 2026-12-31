// Decides which screen to show: the signed-out one, or the log. Starts and stops syncing to match.

import { EMULATORS, FIREBASE_CONFIG } from "./firebase-config.js";
import { startSync } from "./sync.js";

// A fixed version of the Firebase library, so an update can't change the app by surprise.
const FIREBASE_URL = "https://www.gstatic.com/firebasejs/13.5.1";

// What to say when signing in fails, by Firebase's error code.
const NO_CONNECTION = "Signing in needs a connection. Check yours, then try again.";
const SIGN_IN_ERRORS = {
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, then try again.",
  "auth/popup-closed-by-user": "The Google window closed before you finished signing in. Try again when you're ready.",
  "auth/network-request-failed": NO_CONNECTION,
  "auth/cancelled-popup-request": "", // a second click opened a newer popup, so nothing is wrong
};
const OTHER_ERROR = "Sign-in didn't work. Please try again.";

// How long to show only "Loading…" before saying there may be no connection.
const SLOW_LOAD_MS = 8000;

// Parts of the page this script uses.
const signedOutScreen = document.querySelector("#signed-out");
const logScreen = document.querySelector("#log");
const authStatus = document.querySelector("#auth-status");
const signInButton = document.querySelector("#sign-in-button");
const signOutButton = document.querySelector("#sign-out-button");
const signedInAs = document.querySelector("#signed-in-as");

// Firebase once it has loaded, or the attempt in progress.
let firebaseLoading = null;

// The signed-in Account's connection to its Entries, from startSync().
let sync = null;

// Downloads Firebase, connects it to the project (or the emulators), and shows the right screen
// now and after every sign-in or sign-out.
async function loadFirebase() {
  const [{ initializeApp }, authLibrary, firestore] = await Promise.all([
    import(`${FIREBASE_URL}/firebase-app.js`),
    import(`${FIREBASE_URL}/firebase-auth.js`),
    import(`${FIREBASE_URL}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  const auth = authLibrary.getAuth(app);
  // Keeps Entries and Unsynced changes on this device, shared by every open tab.
  const database = firestore.initializeFirestore(app, {
    localCache: firestore.persistentLocalCache({ tabManager: firestore.persistentMultipleTabManager() }),
  });
  if (EMULATORS) {
    authLibrary.connectAuthEmulator(auth, EMULATORS.auth, { disableWarnings: true });
    firestore.connectFirestoreEmulator(database, ...EMULATORS.database);
  }
  authLibrary.onAuthStateChanged(auth, (user) => {
    switchAccount(user, { database, firestore });
    showScreen(user);
  });
  await auth.authStateReady(); // waits until it knows whether someone is signed in
  return { auth, ...authLibrary };
}

// Returns Firebase, loading it only once. A failed attempt is forgotten, so it can be retried.
function getFirebase() {
  firebaseLoading ??= loadFirebase().catch((error) => {
    firebaseLoading = null;
    throw error;
  });
  return firebaseLoading;
}

// Shows the signed-out screen when Firebase can't be reached.
function showNoConnection() {
  signedOutScreen.hidden = false;
  authStatus.textContent = NO_CONNECTION;
}

// Loads Firebase. If that fails or is slow, says so. A slow load can still finish later.
async function start() {
  const slowTimer = setTimeout(showNoConnection, SLOW_LOAD_MS);
  try {
    await getFirebase();
  } catch (error) {
    console.error(error);
    showNoConnection();
  } finally {
    clearTimeout(slowTimer);
  }
}

// Stops syncing the last Account and starts the new one, if any. The functions it calls to
// change the page are in script.js.
function switchAccount(user, databaseTools) {
  // On the first sign-in there is nothing to clear, and the Back button may have refilled the form.
  if (sync || user === null) closeLog();
  sync?.stop();
  sync = null;
  if (user === null) return;
  sync = startSync(databaseTools, user.uid, {
    onEntries: showEntries, onStatus: showSyncStatus, onRefused: showRefused, onStopped: showSyncStopped,
  });
  openLog(sync);
}

// Shows the log to a signed-in user, or the signed-out screen to anyone else. If that replaces
// the other screen, focus moves too, so keyboard and screen reader users land in the right place.
function showScreen(user) {
  const justSignedIn = user !== null && !signedOutScreen.hidden;
  const justSignedOut = user === null && !logScreen.hidden;

  signedOutScreen.hidden = user !== null;
  logScreen.hidden = user === null;
  signedInAs.textContent = user ? `Signed in as ${user.email ?? user.displayName}` : "";
  authStatus.textContent = justSignedOut ? "You're signed out." : "";

  if (justSignedIn) signedInAs.focus();
  if (justSignedOut) signInButton.focus();
}

// Opens Google's popup. Firebase asks only for basic details unless told otherwise.
async function signIn() {
  authStatus.textContent = "";
  if (!navigator.onLine) {
    setTimeout(showNoConnection, 100); // the short gap lets a repeated message be announced again
    return;
  }

  let firebase;
  try {
    authStatus.textContent = "Loading…";
    firebase = await getFirebase();
    authStatus.textContent = "";
  } catch (error) {
    console.error(error);
    showNoConnection();
    return;
  }

  if (firebase.auth.currentUser) return; // the load found an earlier session

  // Browsers block a popup that opens too long after the click, such as after a slow load.
  if (navigator.userActivation?.isActive === false) {
    authStatus.textContent = "Google sign-in is ready now. Click the button again.";
    return;
  }

  try {
    await firebase.signInWithPopup(firebase.auth, new firebase.GoogleAuthProvider());
  } catch (error) {
    console.error(error);
    if (firebase.auth.currentUser) return; // already signed in from another tab
    authStatus.textContent = SIGN_IN_ERRORS[error.code] ?? OTHER_ERROR;
  }
}

// Ends the session. showScreen() then runs by itself.
async function signOut() {
  try {
    const firebase = await getFirebase();
    await firebase.signOut(firebase.auth);
  } catch (error) {
    console.error(error);
    authStatus.textContent = "Couldn't sign out. Please try again.";
  }
}

signInButton.addEventListener("click", signIn);
signOutButton.addEventListener("click", signOut);
window.addEventListener("online", start); // tries again by itself if the first load failed
start();
