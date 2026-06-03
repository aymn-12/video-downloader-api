import { spawn } from "bun";

console.log("Starting Viddly API and Worker via native Bun process management...");

const server = spawn({
  cmd: ["bun", "src/server.js"],
  stdout: "inherit",
  stderr: "inherit",
});

const worker = spawn({
  cmd: ["bun", "src/scripts/worker.js"],
  stdout: "inherit",
  stderr: "inherit",
});

process.on("SIGINT", () => {
  console.log("Received SIGINT, shutting down...");
  server.kill();
  worker.kill();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("Received SIGTERM, shutting down...");
  server.kill();
  worker.kill();
  process.exit(0);
});

Promise.all([server.exited, worker.exited]).then(() => {
  console.log("All processes exited.");
});