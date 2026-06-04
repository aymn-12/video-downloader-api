import { Router }                        from "express";
import { fetchInfo, startDownload, getDownloadStatus, streamFile, proxyDownload, processDownload, proxyThumbnail, processAsyncDownload, getTaskProgress, downloadTaskFile, diagnoseYtdlp } from "../controllers/download.controller.js";
import { protect, optionalAuth }           from "../middlewares/auth.middleware.js";
import { downloadLimiter, speedLimiter } from "../middlewares/security/rateLimiter.js";
import { blockSSRF }                     from "../middlewares/security/sanitize.js";
import { validate }                      from "../middlewares/validate.js";
import { downloadRules, infoRules }      from "../validations/download.validation.js";
import { csrfMiddleware }                from "../middlewares/csrf.middleware.js";

const router = Router();

/**
 * @swagger
 * /download/info:
 *   post:
 *     summary: Get video information and available formats
 *     tags: [Download]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               url:
 *                 type: string
 *                 description: The URL of the video (YouTube, TikTok, etc.)
 *     responses:
 *       200:
 *         description: Video info retrieved successfully
 *       400:
 *         description: Invalid URL
 */
// معلومات الفيديو — لا يحتاج auth (للمعاينة)
router.post("/info",
  speedLimiter, blockSSRF, infoRules, validate,
  fetchInfo
);

// بدء التنزيل — يحتاج rate limit
router.post("/start",
  optionalAuth, downloadLimiter, blockSSRF, downloadRules, validate,
  startDownload
);

router.post("/process-async", processAsyncDownload);
router.get("/progress/:taskId", getTaskProgress);
router.get("/file-task/:taskId", downloadTaskFile);

// حالة التنزيل
router.get("/status/:downloadId", getDownloadStatus);

// تحميل الملف
router.get("/file/:downloadId", streamFile);

// Proxy stream to force download
router.get("/proxy", proxyDownload);

// Server-side process stream for 1080p+ merging
router.get("/process", processDownload);

// Thumbnail image proxy to bypass CORS/Hotlink restrictions
router.get("/thumbnail", proxyThumbnail);

// Diagnostic endpoint — shows exact yt-dlp output for debugging on Render
router.get("/diagnose", diagnoseYtdlp);

export default router;
