import { spawn }      from "child_process";
import path           from "path";
import fs             from "fs";
import { v4 as uuid } from "uuid";
import { logger }     from "../../utils/logger.js";
import { AppError }   from "../../utils/AppError.js";
import { isNSFW }     from "../../utils/nsfwFilter.js";
import ffmpegStatic   from "ffmpeg-static";
import { hasOAuthToken, OAUTH_TOKEN_PATH } from '../../utils/setupOAuth.js';

export const resolveYtDlp = () => {
  if (process.env.YTDLP_PATH && fs.existsSync(path.resolve(process.env.YTDLP_PATH))) {
    return path.resolve(process.env.YTDLP_PATH);
  }
  const localExe = path.resolve(process.cwd(), "yt-dlp.exe");
  if (fs.existsSync(localExe)) {
    return localExe;
  }
  return process.env.YTDLP_PATH || "yt-dlp";
};

export const resolveFFmpeg = () => {
  const localExe = path.resolve(process.cwd(), "ffmpeg.exe");
  if (fs.existsSync(localExe)) return localExe;

  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }

  try {
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
      return ffmpegStatic;
    }
  } catch {}

  return null;
};

const TMPDIR = process.env.TEMP_DIR ? path.resolve(process.env.TEMP_DIR) : path.resolve("./temp/downloads");

// Cookies file - resolved from process working directory
const COOKIES_PATH = path.join(process.cwd(), "cookies.txt");
const hasCookies = () => fs.existsSync(COOKIES_PATH);

const fetchRemotePoToken = async () => {
  const url = process.env.POT_SERVICE_URL;
  if (!url) return null;
  try {
    const res = await fetch(url + '/token', {
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return null;
    return await res.json(); // { visitorData, poToken }
  } catch {
    return null;
  }
};

const buildYtArgs = async () => {
  const args = [
    "--js-runtimes", "node",
    "--no-warnings",
    "--socket-timeout", "15",
  ];

  const tokens = await fetchRemotePoToken();
  if (tokens?.poToken && tokens?.visitorData) {
    args.push(
      "--extractor-args",
      `youtube:player_client=ios,web,web_embedded;visitor_data=${tokens.visitorData};po_token=web+${tokens.poToken}`
    );
  }

  return args;
};

export const tryExtractionWorker = async (url, quality) => {
  const workerUrl = process.env.EXTRACTION_WORKER_URL;
  if (!workerUrl) return null;
  try {
    const res = await fetch(`${workerUrl}/extract`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": process.env.WORKER_API_KEY || ""
      },
      body: JSON.stringify({ url, quality })
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    logger.error(`[Extraction Worker] Failed: ${err.message}`);
    return null;
  }
};

/** استخرج معلومات الفيديو بدون تنزيل */
export const getVideoInfo = (url) =>
  new Promise(async (resolve, reject) => {
    let output = "";
    let errOut = "";

    const isYouTube = /youtu\.?be/.test(url);
    const args = [
      "--dump-json",
      "--no-playlist",
      "--no-warnings",
      "--no-check-certificate",
      "--extractor-retries", "1",
      "--socket-timeout", "15"
    ];
    if (isYouTube) {
      args.push(...(await buildYtArgs()));
      if (process.env.RESIDENTIAL_PROXY) {
        args.push("--proxy", process.env.RESIDENTIAL_PROXY);
      }
    }
    if (hasCookies()) args.push("--cookies", COOKIES_PATH);
    args.push(url);

    const proc = spawn(resolveYtDlp(), args);
    const ttl = setTimeout(() => {
      proc.kill();
      reject(new AppError("Video info fetch timed out. The platform may be slow or blocking requests.", 504));
    }, 30_000);

    proc.stdout.on("data", (d) => (output += d.toString()));
    proc.stderr.on("data", (d) => (errOut += d.toString()));
    proc.on("error", (err) => {
      clearTimeout(ttl);
      logger.error(`[yt-dlp info] spawn error: ${err.message}`);
      reject(new AppError(`Failed to process video URL. Internal extraction error.`, 500));
    });
    proc.on("close", (code) => {
      clearTimeout(ttl);
      if (code !== 0) {
        logger.error(`[yt-dlp info] exit ${code}: ${errOut}`);
        
        let userError = "Failed to process this URL. It might be private, deleted, or unsupported.";
        if (errOut) {
          const match = errOut.match(/ERROR:\s*(.+)/i);
          if (match && match[1]) {
            const rawError = match[1].trim();
            
            if (rawError.includes("No video could be found in this tweet")) {
              userError = "Sorry, we couldn't find a video at this link. The content might be private, deleted, or requires login.";
            } else if (rawError.includes("age restricted")) {
              userError = "Sorry, this video is age-restricted and cannot be accessed as a guest.";
            } else if (rawError.includes("bot protection") || rawError.includes("Sign in to confirm you")) {
              userError = "YouTube blocked this request due to bot protection. Server cookies are required.";
            } else if (rawError.includes("Private video")) {
              userError = "This video is private and cannot be downloaded.";
            } else if (rawError.includes("removed") || rawError.includes("unavailable")) {
              userError = "This video is no longer available or has been deleted.";
            } else if (rawError.includes("Unsupported URL")) {
              userError = "This URL is unsupported or does not contain a video.";
            } else if (rawError.includes("timed out") || rawError.includes("HTTPSConnection") || rawError.includes("Network is unreachable")) {
              userError = "The server cannot connect. Please check your link or try again later.";
            } else {
              userError = rawError.replace(/^\[.*?\]\s*(?:\d+:\s*)?/, "").split(". Use --cookies")[0];
            }
          }
        }

        return reject(new AppError(userError, 400));
      }
      try {
        const info = JSON.parse(output.trim());
        
        if (isNSFW(info)) {
          logger.warn(`[NSFW Blocked] URL: ${url}, Title: ${info.title}`);
          return reject(new AppError("Sorry, this content violates our policy and cannot be downloaded.", 403));
        }

        resolve(info);
      } catch (err) {
        reject(new AppError("Failed to parse video info", 500));
      }
    });
  });

/**
 * نزّل الفيديو
 * @param {string}   url
 * @param {{ quality?: string, format?: string, cookies?: string }} opts
 * @param {(pct: number, eta: string, speed: string) => void} onProgress
 * @returns {Promise<{ filePath: string, title: string, fileSize: number }>}
 */
export const downloadVideo = (url, opts = {}, onProgress) =>
  new Promise(async (resolve, reject) => {
    const id     = uuid();
    const outTpl = path.join(TMPDIR, `${id}.%(ext)s`);

    let fmt = "bestvideo*+bestaudio/best";
    
    if (opts.quality === "audio") {
      fmt = "bestaudio/best";
    } else if (opts.quality) {
      const heightMatch = opts.quality.match(/(\d+)p?/);
      if (heightMatch && heightMatch[1]) {
        const h = heightMatch[1];
        // If ffmpeg is present: bestvideo[height<=h]+bestaudio/best[height<=h]/best
        // If ffmpeg is not present: fallback to best combined stream with height <= h, then best
        const ffmpegFound = !!resolveFFmpeg();
        fmt = ffmpegFound
          ? `bestvideo[height<=${h}]+bestaudio/bestvideo*+bestaudio/best[height<=${h}]/best`
          : `best[height<=${h}]/bestvideo[height<=${h}]+bestaudio/best`;
      }
    }

    const ffmpegPath = resolveFFmpeg();
    const isYouTube = /youtu\.?be/.test(url);
    const args = [
      "--no-playlist",
      "-f", fmt,
      "--merge-output-format", opts.quality === "audio" ? "mp3" : "mp4",
      "--concurrent-fragments", "4",
      "--newline",
      "--no-warnings",
      "--no-check-certificate",
      "--extractor-retries", "1",
      "--socket-timeout", "15",
      "-o", outTpl,
    ];

    if (ffmpegPath) {
      args.push("--ffmpeg-location", ffmpegPath);
    }

    if (isYouTube) {
      args.push(...(await buildYtArgs()));
      if (process.env.RESIDENTIAL_PROXY) {
        args.push("--proxy", process.env.RESIDENTIAL_PROXY);
      }
    }

    if (opts.cookies) {
      args.push("--cookies", opts.cookies);
    } else if (hasCookies()) {
      args.push("--cookies", COOKIES_PATH);
    }

    args.push(url);

    let finalFile = "";
    let title     = id;
    let dlErrOut  = "";
    const proc    = spawn(resolveYtDlp(), args);
    const ttl = setTimeout(() => {
      proc.kill();
      reject(new AppError("Download timed out. The video may be too long or the server is busy.", 504));
    }, 30 * 60_000);

    proc.on("error", (err) => {
      clearTimeout(ttl);
      logger.error(`[yt-dlp download] spawn error: ${err.message}`);
      reject(new AppError(`Failed to start download process. Internal error.`, 500));
    });

    proc.stdout.on("data", (d) => {
      const lines = d.toString().split("\n");
      for (const line of lines) {
        const pct   = line.match(/(\d+\.?\d*)%/);
        const eta   = line.match(/ETA\s+([\d:]+)/)?.[1]   || "";
        const speed = line.match(/at\s+([\d.]+\w+\/s)/)?.[1] || "";

        if (pct && onProgress) onProgress(parseFloat(pct[1]), eta, speed);

        const dest   = line.match(/\[download\] Destination: (.+)/);
        if (dest) finalFile = dest[1].trim();

        const merger = line.match(/\[Merger\] Merging formats into "(.+)"/);
        if (merger) finalFile = merger[1].trim();

        const titleMatch = line.match(/\[info\].+: (.+)/);
        if (titleMatch) title = titleMatch[1].trim();
      }
    });

    proc.stderr.on("data", (d) => {
      const str = d.toString();
      dlErrOut += str;
      logger.warn(`[yt-dlp] ${str.trim()}`);
    });

    proc.on("close", (code) => {
      clearTimeout(ttl);
      if (code !== 0) {
        let errMsg = "Download failed. The video might be private, age-restricted, or unsupported.";
        if (dlErrOut) {
          const match = dlErrOut.match(/ERROR:\s*(.+)/i);
          if (match && match[1]) {
             errMsg = match[1].trim().split(". Use --cookies")[0];
             if (errMsg.includes("bot protection")) {
               errMsg = "YouTube has blocked this download request due to bot protection. Server cookies are required.";
             }
          }
        }
        return reject(new AppError(errMsg, 503));
      }

      if (!finalFile) {
        try {
          const files = fs.readdirSync(TMPDIR);
          const matched = files.find(f => f.startsWith(id) && !f.endsWith(".part") && !f.endsWith(".ytdl"));
          if (matched) {
            finalFile = path.join(TMPDIR, matched);
          }
        } catch {}
      }

      if (!finalFile)
        return reject(new AppError("Output file not found after download", 500));

      try {
        const { size } = fs.statSync(finalFile);
        resolve({ filePath: finalFile, title, fileSize: size });
      } catch {
        resolve({ filePath: finalFile, title, fileSize: 0 });
      }
    });
  });
