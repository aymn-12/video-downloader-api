import path from "path";
import fs   from "fs";
import { getVideoInfo, tryExtractionWorker } from "../services/downloader/ytdlp.service.js";
import { getYouTubeInfoViaInvidious, getYouTubeDownloadUrl, extractYouTubeId } from "../services/downloader/invidious.service.js";
import { getCachedInfo, setCachedInfo } from "../services/cache/info.cache.js";
import { Download }       from "../models/Download.model.js";
import { User }           from "../models/User.model.js";
import { detectPlatform } from "../utils/detectPlatform.js";
import { AppError }       from "../utils/AppError.js";
import { asyncHandler }   from "../utils/asyncHandler.js";
import { logger }         from "../utils/logger.js";
import { redis }          from "../config/redis.js";
import { scheduleDelete } from "../services/downloader/cleanup.service.js";

const isYouTubeUrl = (url) => /youtu\.?be/.test(url);
const THUMBNAIL_CACHE_TTL = 86400; // 24 hours


// POST /api/v1/download/info
export const fetchInfo = asyncHandler(async (req, res) => {
  const { url } = req.body;

  // ── 1. Try Redis cache (bypass for YouTube as format URLs expire fast) ──
  let cached = null;
  if (!isYouTubeUrl(url)) {
    cached = await getCachedInfo(url);
    if (cached) {
      return res.json({ status: "success", cached: true, data: cached });
    }
  }

  // ── 2. YouTube → use Invidious (bypasses datacenter IP block) ────
  let info;
  if (isYouTubeUrl(url)) {
    try {
      logger.info(`[fetchInfo] YouTube URL detected — using Invidious`);
      info = await getYouTubeInfoViaInvidious(url);
    } catch (invErr) {
      logger.warn(`[fetchInfo] Invidious failed (${invErr.message}), falling back to yt-dlp`);
      try {
        info = await getVideoInfo(url);
      } catch (ytErr) {
        logger.warn(`[fetchInfo] yt-dlp failed, trying extraction worker fallback`);
        info = await tryExtractionWorker(url, null);
        if (!info) throw ytErr; // if worker also fails, throw original yt-dlp error
      }
    }
  } else {
    info = await getVideoInfo(url);
  }

  const TARGET_QUALITIES = [4320, 2160, 1440, 1080, 720, 480, 360, 240, 144];
  const seenQualities = new Set();
  const sortedFormats = (info.formats || []).filter((f) => {
    if (f.vcodec === "none" && f.acodec === "none") return false;
    if (f.protocol?.includes("m3u8") || f.protocol?.includes("dash")) return false;
    if (f.url?.includes(".m3u8") || f.url?.includes(".mpd") || f.url?.includes("manifest.googlevideo.com") || f.url?.includes("hls_playlist")) return false;
    return true;
  }).sort((a, b) => (b.height || 0) - (a.height || 0));

  const bestAudio = sortedFormats.find(f => f.vcodec === "none" && f.acodec !== "none") || null;

  const formats = [];
  for (const f of sortedFormats) {
    if (f.vcodec !== "none" && f.acodec !== "none") {
      const h = f.height ? (f.height <= 144 ? 144 : TARGET_QUALITIES.find(q => f.height >= q) || f.height) : 0;
      const key = `combined_${h}`;
      if (!seenQualities.has(key)) {
        seenQualities.add(key);
        formats.push({ formatId: f.format_id, ext: f.ext || "mp4", quality: h ? `${h}p` : "normal", filesize: f.filesize || f.filesize_approx || 0, hasVideo: true, hasAudio: true, url: f.url, requiresMerge: false });
      }
    } else if (f.vcodec !== "none" && f.acodec === "none" && bestAudio) {
      const h = f.height ? (f.height <= 144 ? 144 : TARGET_QUALITIES.find(q => f.height >= q) || f.height) : 0;
      const key = `merged_${h}`;
      if (!seenQualities.has(key) && h >= 360) {
        seenQualities.add(key);
        formats.push({ formatId: `${f.format_id}+${bestAudio.format_id}`, ext: "mp4", quality: `${h}p`, filesize: (f.filesize || f.filesize_approx || 0) + (bestAudio.filesize || bestAudio.filesize_approx || 0), hasVideo: true, hasAudio: true, url: "", requiresMerge: true });
      }
    }
  }

  if (bestAudio || sortedFormats.some(f => f.vcodec === "none" && f.acodec !== "none")) {
    formats.push({ formatId: "audio-only", ext: "m4a", quality: "Audio Only", filesize: (bestAudio?.filesize || bestAudio?.filesize_approx || 0), hasVideo: false, hasAudio: true, url: bestAudio?.url || "", requiresMerge: false });
  }

  const data = {
    title: info.title, thumbnail: info.thumbnail, duration: info.duration,
    platform: detectPlatform(url), uploader: info.uploader,
    _via_invidious: info._via_invidious || false,
    formats,
  };

  setCachedInfo(url, data);
  res.json({ status: "success", cached: false, data });
});


// POST /api/v1/download/start  — logs to history, returns immediately
export const startDownload = asyncHandler(async (req, res) => {
  const { url, quality = "best", format = "mp4", fileSize, title, thumbnail, platform: plat, duration } = req.body;
  const platform = plat || detectPlatform(url);

  await Download.create({
    user:      req.user?._id || null,
    url,
    platform,
    title,
    thumbnail,
    duration,
    quality,
    format,
    fileSize,
    status:    "done",           // direct download — always "done" from server's perspective
    ip:        req.ip,
    userAgent: req.headers["user-agent"],
  });

  if (req.user) {
    User.findByIdAndUpdate(req.user._id, {
      $inc: { downloadCount: 1 },
      lastDownloadAt: new Date(),
    }).catch(() => {});
  }

  logger.info(`[download] logged direct download for ${req.user ? req.user._id : "guest"} | ${platform}`);

  res.status(202).json({ status: "success", message: "Logged" });
});

// GET /api/v1/download/status/:downloadId
export const getDownloadStatus = asyncHandler(async (req, res, next) => {
  const record = await Download.findOne({
    _id:  req.params.downloadId,
  });
  if (!record) return next(new AppError("Download not found", 404));

  res.json({ status: "success", data: record });
});

// GET /api/v1/download/file/:downloadId  (stream الملف للمستخدم)
export const streamFile = asyncHandler(async (req, res, next) => {
  const record = await Download.findOne({
    _id:  req.params.downloadId,
  });

  if (!record)               return next(new AppError("Download not found", 404));
  if (record.status !== "done") return next(new AppError("File not ready yet", 400));
  if (!record.filePath)      return next(new AppError("File path missing", 500));
  if (!fs.existsSync(record.filePath))
    return next(new AppError("File expired or deleted", 410));

  const filename = `${record.title || record._id}.${record.format}`;
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
  res.setHeader("Content-Type",        record.format === "mp3" ? "audio/mpeg" : "video/mp4");
  if (record.fileSize)
    res.setHeader("Content-Length", record.fileSize);

  const stream = fs.createReadStream(record.filePath);
  stream.pipe(res);
  stream.on("close", () => {
    const TTL = Number(process.env.FILE_TTL_MINUTES || 15) * 60 * 1000;
    scheduleDelete(record.filePath, TTL);
  });
  stream.on("error", (err) => {
    logger.error("[stream] error:", err.message);
    if (!res.headersSent) res.status(500).json({ message: "Stream error" });
  });
});

import axios from "axios";

// GET /api/v1/download/proxy?url=...&ext=mp4&title=... OR ?data=base64
export const proxyDownload = asyncHandler(async (req, res, next) => {
  let url, ext, title, requiresMerge;

  if (req.query.data) {
    try {
      const decoded = JSON.parse(Buffer.from(req.query.data, "base64").toString("utf-8"));
      url = decoded.url;
      ext = decoded.ext || "mp4";
      title = decoded.title || "video";
      requiresMerge = decoded.requiresMerge === true;
    } catch (e) {
      return next(new AppError("Invalid data payload", 400));
    }
  } else {
    url = req.query.url;
    ext = req.query.ext || "mp4";
    title = req.query.title || "video";
    requiresMerge = req.query.requiresMerge === "true";
  }

  if (!url) return next(new AppError("Direct URL is required", 400));

  // ── If the format does NOT require merging, redirect the browser directly ──
  if (!requiresMerge) {
    return res.json({ redirect: true, url });
  }

  // ── requiresMerge === true: pipe the stream through the server ──
  try {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Accept": "*/*"
    };
    if (url.includes("instagram.com") || url.includes("cdninstagram.com")) {
      headers["Referer"] = "https://www.instagram.com/";
    } else if (url.includes("tiktok.com") || url.includes("tiktokcdn.com")) {
      headers["Referer"] = "https://www.tiktok.com/";
    }
    
    if (req.headers.range) {
      headers["Range"] = req.headers.range;
    }

    const response = await axios({
      method: "GET",
      url: url,
      responseType: "stream",
      timeout: 20000,
      headers,
      validateStatus: (status) => status >= 200 && status < 400,
    });

    const safeTitle = encodeURIComponent(title.replace(/[\\/:*?"<>|]/g, "").trim() || "video");

    res.status(response.status);
    res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.${ext}"`);
    res.setHeader("Accept-Ranges", "bytes");

    ["content-type", "content-length", "content-range"].forEach(h => {
      if (response.headers[h]) res.setHeader(h, response.headers[h]);
    });

    response.data.pipe(res);
  } catch (err) {
    logger.error(`[proxy] Error proxying file: ${err.message}`);
    // If proxy fails due to 403 or timeout, fallback by redirecting the user directly to the URL!
    // This ensures they at least get the video (it will play in browser, they can save it) instead of a JSON error.
    if (!res.headersSent) {
      return res.redirect(url);
    }
  }
});

import { downloadVideo } from "../services/downloader/ytdlp.service.js";
import crypto from "crypto";

global.downloadTasks = global.downloadTasks || new Map();

// GET /api/v1/download/process?url=...&formatId=...&title=...
export const processDownload = asyncHandler(async (req, res, next) => {
  const { url, formatId, quality, title = "video" } = req.query;
  if (!url || (!formatId && !quality)) return next(new AppError("URL and formatId/quality are required", 400));

  try {
    let result;
    // For YouTube, use Invidious to get direct URL and redirect
    if (isYouTubeUrl(url)) {
      logger.info(`[process] YouTube URL detected, using Invidious for redirect`);
      try {
        const invData = await getYouTubeDownloadUrl(url, { quality: quality || formatId });
        return res.redirect(invData.streamUrl);
      } catch (err) {
        logger.warn(`[process] Invidious failed, trying extraction worker`);
        const workerInfo = await tryExtractionWorker(url, quality || formatId);
        if (workerInfo && workerInfo.formats && workerInfo.formats.length > 0) {
          return res.redirect(workerInfo.formats[0].url);
        }
        throw err;
      }
    } else {
      // For other platforms, download on server via yt-dlp
      result = await downloadVideo(url, { formatId: formatId || quality });
    }
    
    if (!result || !result.filePath) {
      return next(new AppError("Failed to process video on server", 500));
    }

    const safeTitle = encodeURIComponent(title.replace(/[\\/:*?"<>|]/g, "").trim() || "video");
    res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.mp4"`);
    res.setHeader("Content-Type", "video/mp4");
    if (result.fileSize) res.setHeader("Content-Length", result.fileSize);

    const stream = fs.createReadStream(result.filePath);
    stream.pipe(res);

    stream.on("close", () => fs.unlink(result.filePath, () => {}));
    stream.on("error", () => fs.unlink(result.filePath, () => {}));
  } catch (err) {
    logger.error(`[process] Error processing file: ${err.message}`);
    if (!res.headersSent) res.status(500).json({ message: "Failed to process video" });
  }
});

// POST /api/v1/download/process-async
export const processAsyncDownload = asyncHandler(async (req, res, next) => {
  const { url, formatId, quality, title = "video" } = req.body;
  if (!url || (!formatId && !quality)) return next(new AppError("URL and formatId/quality are required", 400));

  const taskId = crypto.randomUUID();
  global.downloadTasks.set(taskId, {
    status: "preparing",
    percent: 0,
    speed: "",
    eta: "",
    title,
  });

  res.status(202).json({ status: "success", taskId });

  // Process asynchronously
  if (isYouTubeUrl(url)) {
    // For YouTube, just get the URL via Invidious without downloading to server
    getYouTubeDownloadUrl(url, { quality: quality || formatId })
      .then(result => {
        const task = global.downloadTasks.get(taskId);
        if (task && result && result.streamUrl) {
          task.status = "done";
          // We pass the streamUrl as filePath so the frontend can redirect to it
          task.filePath = result.streamUrl;
          task.fileSize = result.filesize;
          task.isDirectUrl = true; // Signal frontend to redirect instead of download from server
        }
      })
      .catch(async err => {
        logger.warn(`[processAsync] Invidious failed, trying extraction worker`);
        const workerInfo = await tryExtractionWorker(url, quality || formatId);
        const task = global.downloadTasks.get(taskId);
        if (task && workerInfo && workerInfo.formats && workerInfo.formats.length > 0) {
          task.status = "done";
          task.filePath = workerInfo.formats[0].url;
          task.fileSize = workerInfo.formats[0].filesize || 0;
          task.isDirectUrl = true;
        } else if (task) {
          task.status = "error";
          task.error = err.message;
        }
      });
  } else {
    // Other platforms: download via yt-dlp to server
    downloadVideo(url, { formatId, quality }, (pct, eta, speed) => {
      const task = global.downloadTasks.get(taskId);
      if (task) {
        task.status = "downloading";
        task.percent = pct;
        task.eta = eta;
        task.speed = speed;
        
        // If yt-dlp percent jumps back to 0 or sits at 100 but not finished, it might be merging
        if (pct === 100) {
          task.status = "merging";
        }
      }
    }).then(result => {
      const task = global.downloadTasks.get(taskId);
      if (task && result && result.filePath) {
        task.status = "done";
        task.filePath = result.filePath;
        task.fileSize = result.fileSize;
        task.isDirectUrl = false;
        
        // Auto-cleanup task and file after 10 minutes if not downloaded
        setTimeout(() => {
          if (global.downloadTasks.has(taskId)) {
            fs.unlink(result.filePath, () => {});
            global.downloadTasks.delete(taskId);
          }
        }, 10 * 60 * 1000);
      } else if (task) {
        task.status = "error";
        task.error = "Failed to process video";
      }
    }).catch(err => {
      const task = global.downloadTasks.get(taskId);
      if (task) {
        task.status = "error";
        task.error = err.message;
      }
      logger.error(`[processAsync] Error: ${err.message}`);
    });
  }
});

// GET /api/v1/download/progress/:taskId
export const getTaskProgress = asyncHandler(async (req, res, next) => {
  const task = global.downloadTasks.get(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found or expired" });
  res.json({ status: "success", data: {
    status: task.status,
    percent: task.percent,
    speed: task.speed,
    eta: task.eta,
    error: task.error
  }});
});

// GET /api/v1/download/file-task/:taskId
export const downloadTaskFile = asyncHandler(async (req, res, next) => {
  const taskId = req.params.taskId;
  const task = global.downloadTasks.get(taskId);
  
  if (!task) return next(new AppError("Task not found or expired", 404));
  if (task.status !== "done") return next(new AppError("File not ready yet", 400));
  if (!task.filePath || !fs.existsSync(task.filePath)) return next(new AppError("File expired or deleted", 410));

  const safeTitle = encodeURIComponent(task.title.replace(/[\\/:*?"<>|]/g, "").trim() || "video");
  res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.mp4"`);
  res.setHeader("Content-Type", "video/mp4");
  if (task.fileSize) res.setHeader("Content-Length", task.fileSize);

  const stream = fs.createReadStream(task.filePath);
  stream.pipe(res);

  stream.on("close", () => {
    // DO NOT delete immediately, as Download Managers (IDM) use multiple connections and close the first one.
    // We will schedule deletion after 15 minutes to allow all parallel downloads to finish.
    const TTL = Number(process.env.FILE_TTL_MINUTES || 15) * 60 * 1000;
    scheduleDelete(task.filePath, TTL);
    
    // Also remove from memory after 15 minutes
    setTimeout(() => {
      global.downloadTasks.delete(taskId);
    }, TTL);
  });
  stream.on("error", () => {
    // Keep it for IDM to retry, it will be cleaned up by the timeout anyway.
  });
});

// GET /api/v1/download/thumbnail?url=...
export const proxyThumbnail = asyncHandler(async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).send("URL required");

  const crypto = require('crypto');
  const urlHash = crypto.createHash('sha256').update(url).digest('hex');
  const cacheKey = `thumb:${urlHash}`;

  try {
    const cached = await redis.getBuffer(cacheKey);
    if (cached) {
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Cache", "HIT");
      return res.send(cached);
    }
  } catch {}

  try {
    const isInsta = url.includes("instagram.com");
    const response = await axios({
      method: "GET",
      url,
      responseType: "arraybuffer",
      timeout: 8000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ...(isInsta ? { "Referer": "https://www.instagram.com/" } : {}),
        "Accept": "image/webp,image/apng,image/*,*/*;q=0.8"
      }
    });

    const buffer = Buffer.from(response.data);
    res.setHeader("Content-Type", response.headers["content-type"] || "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("X-Cache", "MISS");
    res.send(buffer);

    redis.setex(cacheKey, THUMBNAIL_CACHE_TTL, buffer).catch(() => {});
  } catch (err) {
    logger.error(`[thumbnail] Error proxying thumbnail: ${err.message}`);
    res.status(404).send();
  }
});

// GET /api/v1/download/diagnose?url=...
// Returns raw yt-dlp output for debugging on Render
import { spawn as spawnProc } from "child_process";
import os from "os";
const YTDLP_BIN = process.env.YTDLP_PATH ? path.resolve(process.env.YTDLP_PATH) : "yt-dlp";
const COOKIES_FILE = path.join(process.cwd(), "cookies.txt");

export const diagnoseYtdlp = asyncHandler(async (req, res) => {
  const url = req.query.url || "https://youtu.be/EBHnLL7BpsQ";

  const results = {
    url,
    platform: os.platform(),
    arch: os.arch(),
    cwd: process.cwd(),
    cookiesExist: fs.existsSync(COOKIES_FILE),
    cookiesPath: COOKIES_FILE,
    env: {
      NODE_ENV: process.env.NODE_ENV,
      YTDLP_PATH: process.env.YTDLP_PATH || "not set",
      YOUTUBE_COOKIES: process.env.YOUTUBE_COOKIES ? `set (${process.env.YOUTUBE_COOKIES.length} chars)` : "NOT SET"
    }
  };

  // Which yt-dlp
  await new Promise(resolve => {
    let out = ""; let err = "";
    const p = spawnProc("which", ["yt-dlp"]);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", () => { results.ytdlpPath = out.trim() || err.trim(); resolve(); });
  });

  // Get current yt-dlp version
  await new Promise(resolve => {
    let out = ""; let err = "";
    const p = spawnProc(YTDLP_BIN, ["--version"]);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", () => { results.ytdlpVersionBefore = out.trim() || err.trim(); resolve(); });
  });

  // Try yt-dlp self-update first (downloads directly from GitHub, bypasses pip cache)
  await new Promise(resolve => {
    let out = ""; let err = "";
    const p = spawnProc(YTDLP_BIN, ["-U"]);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", code => {
      results.selfUpdateExitCode = code;
      results.selfUpdateOutput = (out + err).slice(0, 1000);
      // If self-update failed, try pip3 --no-cache-dir
      if (code !== 0) {
        const p2 = spawnProc("pip3", ["install", "-U", "yt-dlp", "--break-system-packages", "--no-cache-dir"]);
        let out2 = ""; let err2 = "";
        p2.stdout.on("data", d => out2 += d); p2.stderr.on("data", d => err2 += d);
        p2.on("close", code2 => {
          results.pip3FallbackExitCode = code2;
          results.pip3FallbackOutput = (out2 + err2).slice(0, 500);
          resolve();
        });
      } else {
        resolve();
      }
    });
    setTimeout(() => { p.kill(); results.selfUpdateOutput = "TIMED OUT (30s)"; resolve(); }, 30000);
  });

  // Get yt-dlp version after update
  await new Promise(resolve => {
    let out = ""; let err = "";
    const p = spawnProc(YTDLP_BIN, ["--version"]);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", () => { results.ytdlpVersionAfter = out.trim() || err.trim(); resolve(); });
  });

  // List formats - NO extractor args, just cookies
  const args = ["--list-formats", "--no-warnings", "--socket-timeout", "20"];
  if (results.cookiesExist) args.push("--cookies", COOKIES_FILE);
  args.push(url);

  await new Promise(resolve => {
    let out = ""; let err = "";
    const p = spawnProc(YTDLP_BIN, args);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", code => {
      results.listFormatsExitCode = code;
      results.listFormatsOutput = out.slice(0, 3000);
      results.listFormatsErrors = err.slice(0, 2000);
      resolve();
    });
    setTimeout(() => { p.kill(); results.listFormatsOutput = "TIMED OUT"; resolve(); }, 35000);
  });

  res.json(results);
});
