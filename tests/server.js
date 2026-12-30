import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

// The live site's files, and the type each is sent as.
const FILES = {
  "/": ["index.html", "text/html"],
  "/script.js": ["script.js", "text/javascript"],
  "/auth.js": ["auth.js", "text/javascript"],
  "/sync.js": ["sync.js", "text/javascript"],
  "/styles.css": ["styles.css", "text/css"],
};

// Serves the site folder to this computer only.
createServer(async (request, response) => {
  const file = FILES[request.url];
  if (!file) return response.writeHead(404).end();
  const body = await readFile(new URL(`../site/${file[0]}`, import.meta.url));
  response.writeHead(200, { "Content-Type": file[1] }).end(body);
}).listen(4173, "localhost", () => console.log("Workout Log is at http://localhost:4173"));
