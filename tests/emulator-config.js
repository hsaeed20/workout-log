// The local server sends this in place of site/firebase-config.js, so `npm start` and the tests
// use the pretend sign-in and database on this computer.
export const FIREBASE_CONFIG = {
  apiKey: "demo-key",
  authDomain: "demo-workout-log.firebaseapp.com",
  projectId: "demo-workout-log",
};

export const EMULATORS = {
  auth: "http://127.0.0.1:9099",
  database: ["127.0.0.1", 8080],
};
