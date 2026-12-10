import "dotenv/config";
import http          from "http";
import fs            from "fs";
import { exec }      from "child_process";
import app           from "./app.js";
import { initWS }    from "./services/ws/ws.server.js";
import { logger }    from "./utils/logger.js";
import { setupOAuthToken } from './utils/setupOAuth.js';

setupOAuthToken();

// ── Update yt-dlp to latest version in background ───────────────────────────
logger.info("[startup] Starting yt-dlp update in background...");
const ytdlpCmd = process.env.YTDLP_PATH || "yt-dlp";

exec(`${ytdlpCmd} -U`, { timeout: 60_000 }, (err) => {
  if (!err) {
    exec(`${ytdlpCmd} --version`, (vErr, stdout) => {
      if (!vErr) logger.info(`[startup] yt-dlp updated to: ${stdout.trim()}`);
    });
  } else {
    logger.warn(`[startup] yt-dlp self-update: ${err.message}`);
    if (process.platform !== "win32") {
      exec("pip3 uninstall -y yt-dlp-youtube-oauth2 --break-system-packages; pip3 install -U yt-dlp curl-cffi --break-system-packages --no-cache-dir", { timeout: 120_000 }, (pipErr) => {
        if (!pipErr) {
          exec(`${ytdlpCmd} --version`, (vErr, stdout) => {
            if (!vErr) logger.info(`[startup] yt-dlp pip-updated to: ${stdout.trim()}`);
          });
        } else {
          logger.error(`[startup] All update methods failed: ${pipErr.message}`);
        }
      });
    }
  }
});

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
