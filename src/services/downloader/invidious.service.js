/**
 * Invidious-based YouTube extractor
 * Solves the problem of YouTube blocking datacenter IPs (like Render)
 * Invidious instances can access YouTube and return stream URLs via their open API
 */

import { logger } from "../../utils/logger.js";

// Public Invidious instances — fallback list
let INVIDIOUS_INSTANCES = [
  "https://inv.tux.pizza",
  "https://invidious.privacydev.net",
  "https://invidious.private.coffee",
  "https://vid.puffyan.us",
];

let lastInstancesFetch = 0;

const loadInstances = async () => {
  if (Date.now() - lastInstancesFetch < 60 * 60 * 1000) return;
  try {
    const res = await fetch("https://api.invidious.io/instances.json?sort_by=health");
    if (!res.ok) return;
    const data = await res.json();
    const valid = data
      .filter(i => i[1] && i[1].api === true && i[1].type === "https")
      .map(i => i[1].uri)
      .slice(0, 5);
    if (valid.length > 0) {
      INVIDIOUS_INSTANCES = valid;
      lastInstancesFetch = Date.now();
      logger.info(`Loaded ${valid.length} Invidious instances dynamically.`);
    }
  } catch (err) {
    logger.warn(`Failed to load dynamic Invidious instances: ${err.message}`);
  }
};

/**
 * Extract YouTube video ID from any YouTube URL format
 */
export const extractYouTubeId = (url) => {
  const patterns = [
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

/**
 * Fetch from Invidious API with automatic instance fallback
 */
const fetchFromInvidious = async (videoId) => {
  await loadInstances();
  
  // Create an array of promises to fetch from all instances concurrently
  const fetchPromises = INVIDIOUS_INSTANCES.map(async (instance) => {
    const controller = new AbortController();
    // 5 seconds timeout is plenty for a fast instance
    const timer = setTimeout(() => controller.abort(), 5_000);
    
    try {
      const res = await fetch(`${instance}/api/v1/videos/${videoId}?fields=title,author,lengthSeconds,videoThumbnails,adaptiveFormats,formatStreams`, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      clearTimeout(timer);
      
      if (!res.ok) throw new Error(`${instance}: HTTP ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(`${instance}: ${data.error}`);
      
      return { data, instance }; // The first one to succeed resolves the Promise.any
    } catch (err) {
      clearTimeout(timer);
      throw new Error(`${instance}: ${err.message}`);
    }
  });

  try {
    // Return the FIRST successful response
    const result = await Promise.any(fetchPromises);
    logger.info(`[invidious] Successfully fetched from ${result.instance}`);
    return result;
  } catch (aggregateErr) {
    // If ALL instances fail, aggregateErr.errors contains the rejection reasons
    throw new Error(`All Invidious instances failed:\n${aggregateErr.errors.map(e => e.message).join("\n")}`);
  }
};

/**
 * Get YouTube video info via Invidious — replacement for yt-dlp getVideoInfo for YouTube
 */
export const getYouTubeInfoViaInvidious = async (url) => {
  const videoId = extractYouTubeId(url);
  if (!videoId) throw new Error("Could not extract YouTube video ID from URL");

  const { data } = await fetchFromInvidious(videoId);

  // Build thumbnail URL
  const thumbnail = data.videoThumbnails?.find(t => t.quality === "maxresdefault")?.url
    || data.videoThumbnails?.find(t => t.quality === "hqdefault")?.url
    || data.videoThumbnails?.[0]?.url || "";

  // Build formats from adaptiveFormats + formatStreams
  const formats = [];

  // formatStreams = pre-merged video+audio (lower quality)
  for (const f of (data.formatStreams || [])) {
    formats.push({
      format_id: f.itag?.toString() || "combined",
      ext: f.container || "mp4",
      height: f.resolution ? parseInt(f.resolution) : null,
      width: null,
      vcodec: f.encoding || "avc1",
      acodec: "mp4a.40.2",
      url: f.url,
      filesize: null,
      filesize_approx: null,
      format_note: f.qualityLabel || f.resolution || "",
      protocol: "https",
      abr: null,
    });
  }

  // adaptiveFormats = separate video-only or audio-only streams
  for (const f of (data.adaptiveFormats || [])) {
    const isVideo = f.type?.includes("video");
    const isAudio = f.type?.includes("audio");
    formats.push({
      format_id: f.itag?.toString() || "adaptive",
      ext: f.container || (isAudio ? "webm" : "mp4"),
      height: f.resolution ? parseInt(f.resolution) : null,
      width: null,
      vcodec: isVideo ? (f.encoding || "vp9") : "none",
      acodec: isAudio ? (f.encoding || "opus") : "none",
      url: f.url,
      filesize: f.contentLength ? parseInt(f.contentLength) : null,
      filesize_approx: null,
      format_note: f.qualityLabel || f.resolution || (isAudio ? "audio" : ""),
      protocol: "https",
      abr: isAudio ? (f.bitrate ? Math.round(f.bitrate / 1000) : null) : null,
    });
  }

  return {
    id: videoId,
    title: data.title || videoId,
    thumbnail,
    duration: data.lengthSeconds || 0,
    uploader: data.author || "Unknown",
    formats,
    _via_invidious: true,
  };
};

/**
 * Download a YouTube video via a direct stream URL from Invidious
 * Returns a proxied stream response
 */
export const getYouTubeDownloadUrl = async (url, opts = {}) => {
  const videoId = extractYouTubeId(url);
  if (!videoId) throw new Error("Could not extract YouTube video ID");

  const { data, instance } = await fetchFromInvidious(videoId);
  const allFormats = [...(data.formatStreams || []), ...(data.adaptiveFormats || [])];

  let selected = null;

  if (opts.quality === "audio") {
    // Best audio-only
    selected = allFormats
      .filter(f => f.type?.includes("audio"))
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
  } else if (opts.quality) {
    const heightMatch = opts.quality.match(/(\d+)/);
    const maxHeight = heightMatch ? parseInt(heightMatch[1]) : 1080;
    // Try formatStreams (pre-merged) first at desired height
    selected = (data.formatStreams || [])
      .filter(f => {
        const h = f.resolution ? parseInt(f.resolution) : 0;
        return h <= maxHeight && h > 0;
      })
      .sort((a, b) => parseInt(b.resolution || 0) - parseInt(a.resolution || 0))[0];
    // Fallback to best combined
    if (!selected) selected = (data.formatStreams || []).sort((a, b) => parseInt(b.resolution || 0) - parseInt(a.resolution || 0))[0];
  } else {
    // Best available combined
    selected = (data.formatStreams || []).sort((a, b) => parseInt(b.resolution || 0) - parseInt(a.resolution || 0))[0]
      || allFormats[0];
  }

  if (!selected || !selected.url) throw new Error("No suitable format found via Invidious");

  // Invidious proxies the stream URL through itself, so we return the proxied URL
  // which doesn't require datacenter IP access to YouTube CDN
  const streamUrl = selected.url.startsWith("http") ? selected.url : `${instance}${selected.url}`;

  return {
    streamUrl,
    ext: selected.container || "mp4",
    quality: selected.qualityLabel || selected.resolution || opts.quality || "best",
    title: data.title || videoId,
    filesize: selected.contentLength ? parseInt(selected.contentLength) : null,
  };
};
