import { spawn } from "child_process";

console.log("Starting Viddly API and Worker via Node.js...");

const nodeBin = process.execPath;
const server = spawn(nodeBin, ["src/server.js"], { stdio: "inherit" });
const worker = spawn(nodeBin, ["src/scripts/worker.js"], { stdio: "inherit" });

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
