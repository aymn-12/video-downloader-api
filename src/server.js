import "dotenv/config";
import http          from "http";
import fs            from "fs";
import { execSync }  from "child_process";
import app           from "./app.js";
import { initWS }    from "./services/ws/ws.server.js";
import { logger }    from "./utils/logger.js";

// ── Update yt-dlp to latest version at startup ──────────────────────────────
try {
  logger.info("[startup] Updating yt-dlp via pip3...");
  execSync("pip3 install -U yt-dlp --break-system-packages", { timeout: 60_000, stdio: "pipe" });
  const version = execSync("yt-dlp --version", { encoding: "utf8", timeout: 5000 }).trim();
  logger.info(`[startup] yt-dlp updated to: ${version}`);
} catch (err) {
  logger.warn(`[startup] pip3 update failed, trying curl: ${err.message}`);
  try {
    execSync(
      "curl -sL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /tmp/yt-dlp-new && chmod a+rx /tmp/yt-dlp-new && mv -f /tmp/yt-dlp-new /usr/local/bin/yt-dlp",
      { timeout: 60_000, stdio: "pipe" }
    );
    const version = execSync("yt-dlp --version", { encoding: "utf8", timeout: 5000 }).trim();
    logger.info(`[startup] yt-dlp curl-updated to: ${version}`);
  } catch (curlErr) {
    logger.error(`[startup] All update methods failed: ${curlErr.message}`);
  }
}

// ── Write YouTube cookies from env var ──────────────────────────────────────
if (process.env.YOUTUBE_COOKIES) {
  try {
    fs.writeFileSync("cookies.txt", process.env.YOUTUBE_COOKIES);
    logger.info("Successfully created cookies.txt from environment variables.");
  } catch (err) {
    logger.error("Failed to write cookies.txt:", err);
  }
}


const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initWS(httpServer);

httpServer.listen(PORT, () => {
  logger.info(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);
});

process.on("unhandledRejection", (err) => {
  logger.error("Unhandled Rejection:", err);
  httpServer.close(() => process.exit(1));
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught Exception:", err);
  process.exit(1);
});
