import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

// Uses the emulators unless started with --real, which uses the real Firebase project.
const useReal = process.argv.includes("--real");

// The live site's files, and the type each is sent as.
const FILES = {
  "/": ["../site/index.html", "text/html"],
  "/script.js": ["../site/script.js", "text/javascript"],
  "/auth.js": ["../site/auth.js", "text/javascript"],
  "/sync.js": ["../site/sync.js", "text/javascript"],
  "/waiting.js": ["../site/waiting.js", "text/javascript"],
  "/firebase-config.js": [useReal ? "../site/firebase-config.js" : "emulator-config.js", "text/javascript"],
  "/styles.css": ["../site/styles.css", "text/css"],
};

// Serves the site folder to this computer only.
createServer(async (request, response) => {
  const file = FILES[request.url];
  if (!file) return response.writeHead(404).end();
  const body = await readFile(new URL(file[0], import.meta.url));
  // "no-cache" stops the browser reusing the other project's settings after a switch.
  response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-cache" }).end(body);
}).listen(4173, "localhost", () => {
  const project = useReal ? "the REAL project: workouts you add are kept" : "the emulators";
  console.log(`Workout Log is at http://localhost:4173, using ${project}`);
});
