// Decides which screen to show: the signed-out one, or the log.

// A fixed version of the Firebase library, so an update can't change the app by surprise.
const FIREBASE_URL = "https://www.gstatic.com/firebasejs/13.5.1";

// The pretend Google sign-in on this computer. The real project isn't set up yet.
const FIREBASE_CONFIG = {
  projectId: "demo-workout-log",
  apiKey: "demo-key",
  authDomain: "demo-workout-log.firebaseapp.com",
};
const EMULATOR_URL = "http://127.0.0.1:9099";

// What to say when signing in fails, by Firebase's error code.
const NO_CONNECTION = "Signing in needs a connection. Check yours, then try again.";
const SIGN_IN_ERRORS = {
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, then try again.",
  "auth/popup-closed-by-user": "The Google window closed before you finished signing in. Try again when you're ready.",
  "auth/network-request-failed": NO_CONNECTION,
  "auth/cancelled-popup-request": "", // a second click opened a newer popup, so nothing is wrong
};
const OTHER_ERROR = "Sign-in didn't work. Please try again.";

// Parts of the page this script uses.
const signedOutScreen = document.querySelector("#signed-out");
const logScreen = document.querySelector("#log");
const authStatus = document.querySelector("#auth-status");
const signInButton = document.querySelector("#sign-in-button");
const signOutButton = document.querySelector("#sign-out-button");
const accountName = document.querySelector("#account-name");

// Firebase once it has loaded, or the attempt in progress.
let firebaseLoading = null;

// Downloads Firebase and connects it to the emulator.
async function loadFirebase() {
  const [{ initializeApp }, authLibrary] = await Promise.all([
    import(`${FIREBASE_URL}/firebase-app.js`),
    import(`${FIREBASE_URL}/firebase-auth.js`),
  ]);
  const auth = authLibrary.getAuth(initializeApp(FIREBASE_CONFIG));
  authLibrary.connectAuthEmulator(auth, EMULATOR_URL, { disableWarnings: true });
  authLibrary.onAuthStateChanged(auth, showScreen);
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

// Loads Firebase, which then shows the right screen. Without it, only the signed-out screen can show.
async function start() {
  try {
    await getFirebase();
  } catch (error) {
    console.error(error);
    signedOutScreen.hidden = false;
    authStatus.textContent = NO_CONNECTION;
  }
}

// Shows the log to a signed-in user, or the signed-out screen to anyone else. If that replaces
// the other screen, focus moves too, so keyboard and screen reader users land in the right place.
function showScreen(user) {
  const justSignedIn = user !== null && !signedOutScreen.hidden;
  const justSignedOut = user === null && !logScreen.hidden;

  signedOutScreen.hidden = user !== null;
  logScreen.hidden = user === null;
  accountName.textContent = user ? `Signed in as ${user.email ?? user.displayName}` : "";
  authStatus.textContent = justSignedOut ? "You're signed out." : "";

  if (justSignedIn) accountName.focus();
  if (justSignedOut) signInButton.focus();
}

// Opens Google's popup. Firebase asks only for basic details unless told otherwise.
async function signIn() {
  authStatus.textContent = ""; // cleared first, so a repeated message is announced again
  if (!navigator.onLine) {
    authStatus.textContent = NO_CONNECTION;
    return;
  }

  let firebase;
  try {
    firebase = await getFirebase();
  } catch (error) {
    console.error(error);
    authStatus.textContent = NO_CONNECTION;
    return;
  }

  try {
    await firebase.signInWithPopup(firebase.auth, new firebase.GoogleAuthProvider());
  } catch (error) {
    console.error(error);
    authStatus.textContent = SIGN_IN_ERRORS[error.code] ?? OTHER_ERROR;
  }
}

// Ends the session. showScreen() then runs by itself.
async function signOut() {
  const firebase = await getFirebase();
  await firebase.signOut(firebase.auth);
}

signInButton.addEventListener("click", signIn);
signOutButton.addEventListener("click", signOut);
window.addEventListener("online", start); // tries again by itself if the first load failed
start();
