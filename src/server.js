import "dotenv/config";
import http          from "http";
import fs            from "fs";
import { execSync }  from "child_process";
import app           from "./app.js";
import { initWS }    from "./services/ws/ws.server.js";
import { logger }    from "./utils/logger.js";
import { getPoTokens } from "./services/poToken.service.js";

import { exec }  from "child_process";

// ── Update yt-dlp to latest version in background ───────────────────────────
logger.info("[startup] Starting yt-dlp update in background...");
exec("yt-dlp -U", { timeout: 60_000 }, (err) => {
  if (!err) {
    exec("yt-dlp --version", (err, stdout) => {
      if (!err) logger.info(`[startup] yt-dlp updated to: ${stdout.trim()}`);
    });
  } else {
    logger.warn(`[startup] yt-dlp self-update failed, trying pip3 --no-cache-dir: ${err.message}`);
    exec("pip3 install -U yt-dlp yt-dlp-youtube-oauth2 --break-system-packages --no-cache-dir", { timeout: 120_000 }, (pipErr) => {
      if (!pipErr) {
        exec("yt-dlp --version", (err, stdout) => {
          if (!err) logger.info(`[startup] yt-dlp pip-updated to: ${stdout.trim()}`);
        });
      } else {
        logger.error(`[startup] All update methods failed: ${pipErr.message}`);
      }
    });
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

if (process.env.YOUTUBE_OAUTH2_TOKEN) {
  try {
    fs.writeFileSync("youtube_oauth2_token.json", process.env.YOUTUBE_OAUTH2_TOKEN);
    logger.info("Successfully created youtube_oauth2_token.json from environment variables.");
  } catch (err) {
    logger.error("Failed to write youtube_oauth2_token.json:", err);
  }
}


const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initWS(httpServer);

// ── Warm up and auto-refresh PO token ───────────────────────────────────────
getPoTokens().catch(() => {});
setInterval(() => {
  getPoTokens().catch(() => {});
}, 20 * 60 * 1000);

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
