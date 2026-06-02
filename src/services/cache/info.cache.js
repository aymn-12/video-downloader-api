import { redis } from "../../config/redis.js";
import { logger } from "../../utils/logger.js";

const INFO_TTL = 60 * 30; // 30 minutes

/**
 * Generate a normalised cache key for a video URL.
 * Strips tracking params so `?si=xxx` variants of the same video hit the same key.
 */
function cacheKey(url) {
  try {
    const u = new URL(url);
    // Keep only the video-identity params
    const KEEP = ["v", "id", "video_id"];
    const cleaned = new URLSearchParams();
    for (const k of KEEP) {
      if (u.searchParams.has(k)) cleaned.set(k, u.searchParams.get(k));
    }
    const base = `${u.hostname}${u.pathname}`;
    const qs   = cleaned.toString();
    return `info:${base}${qs ? "?" + qs : ""}`;
  } catch {
    return `info:${url}`;
  }
}

/** Read cached video info. Returns parsed object or null. */
export async function getCachedInfo(url) {
  try {
    const raw = await redis.get(cacheKey(url));
    if (!raw) return null;
    logger.info(`[cache] HIT  ${cacheKey(url)}`);
    return JSON.parse(raw);
  } catch (err) {
    logger.warn(`[cache] read error: ${err.message}`);
    return null;
  }
}

/** Store video info in Redis with TTL. */
export async function setCachedInfo(url, data) {
  try {
    await redis.setex(cacheKey(url), INFO_TTL, JSON.stringify(data));
    logger.info(`[cache] SET  ${cacheKey(url)} (TTL ${INFO_TTL}s)`);
  } catch (err) {
    logger.warn(`[cache] write error: ${err.message}`);
  }
}

/** Invalidate a specific URL cache entry. */
export async function invalidateCache(url) {
  try {
    await redis.del(cacheKey(url));
  } catch {}
}
