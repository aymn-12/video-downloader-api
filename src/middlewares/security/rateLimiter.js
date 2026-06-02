import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import slowDown   from "express-slow-down";

// ── Global limiter ──────────────────────────────────────────
export const globalLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      Number(process.env.RATE_LIMIT_MAX) || 200,   // was 100
  standardHeaders: true,
  legacyHeaders:   false,
  // Skip OPTIONS requests, progress polling (causes 429), and authenticated non-download requests
  skip: (req) => req.method === "OPTIONS" || req.path.includes('/download/progress') || (req.headers.authorization && !req.path.startsWith('/api/v1/download')),
  message: { status: "fail", message: "Too many requests, slow down." },
});

// ── Auth limiter (stricter — منع brute force) ───────────────
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 دقيقة
  max:      15,               // 15 محاولات فقط
  message: { status: "fail", message: "Too many login attempts, try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders:   false,
  skipSuccessfulRequests: true,
});

// ── Download limiter ────────────────────────────────────────
export const downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,  // ساعة
  max:      Number(process.env.DOWNLOAD_LIMIT_PER_HOUR) || 10,
  keyGenerator: (req, res) => req.user?._id?.toString() || ipKeyGenerator(req, res),
  message: { status: "fail", message: "Download limit reached. Please wait before trying again." },
  standardHeaders: true,
  legacyHeaders:   false,
});

// ── Speed limiter (يبطئ بدل ما يحجب كلياً) ─────────────────
export const speedLimiter = slowDown({
  windowMs:          15 * 60 * 1000,
  delayAfter:        50,
  delayMs:           (hits) => hits * 100,
});
