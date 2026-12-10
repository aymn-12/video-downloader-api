import express           from "express";
import compression       from "compression";
import cors              from "cors";
import helmet            from "helmet";
import morgan            from "morgan";
import cookieParser      from "cookie-parser";
import hpp               from "hpp";
import { env }           from "./config/env.js"; // This validates ENV automatically

import mongoose          from "mongoose";
import { redis }         from "./config/redis.js";
import { connectDB }     from "./config/db.js";
import { errorHandler }  from "./middlewares/errorHandler.js";
import { notFound }      from "./middlewares/notFound.js";
import { globalLimiter } from "./middlewares/security/rateLimiter.js";
import { logger }        from "./utils/logger.js";
import { xssClean }      from "./middlewares/security/xssClean.js";

import authRoutes     from "./routes/auth.routes.js";
import downloadRoutes from "./routes/download.routes.js";
import userRoutes     from "./routes/user.routes.js";

import { exec } from "child_process";
connectDB();

exec(`${process.env.YTDLP_PATH || "yt-dlp"} --version`, (err, stdout) => {
  if (err) {
    logger.warn("[startup] yt-dlp not found. Download endpoints will return 503.");
  } else {
    logger.info(`[startup] yt-dlp version: ${stdout.trim()}`);
  }
});

const app = express();

// ── Security headers ────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// ── Compression (gzip/brotli) for faster response sizes ────
app.use(compression({
  level: 6,
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers["x-no-compression"]) return false;
    return compression.filter(req, res);
  },
}));

// ── CORS ────────────────────────────────────────────────────
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim());
allowedOrigins.push("https://snaptio.vercel.app");

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (
      process.env.NODE_ENV === "development" &&
      (/^https?:\/\/localhost(:\d+)?$/.test(origin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin))
    ) {
      return cb(null, true);
    }
    if (allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error("Not allowed by CORS"));
  },
  credentials: true,
}));

// ── Body & Cookie parsing ────────────────────────────────────
app.use(express.json({ limit: "10kb" }));       // منع JSON كبير الحجم
app.use(express.urlencoded({ extended: true, limit: "10kb" }));
app.use(cookieParser());

// ── Sanitize & protect ──────────────────────────────────────
app.use(xssClean);           // منع XSS
app.use(hpp());              // منع HTTP Parameter Pollution

// ── Logging ─────────────────────────────────────────────────
app.use(morgan("combined", {
  stream: { write: (msg) => logger.http(msg.trim()) },
  skip: () => process.env.NODE_ENV === "test",
}));

// ── Global rate limiter ─────────────────────────────────────
app.use(globalLimiter);

// ── Trust proxy (لو خلف Nginx/Reverse proxy) ───────────────
app.set("trust proxy", 1);

import { setupSwagger }  from "./config/swagger.js";

// ── Routes ──────────────────────────────────────────────────
setupSwagger(app);

app.get("/health", async (_req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  const redisStatus = (redis.status === "ready" || redis.status === "connect") ? "connected" : "disconnected";
  const isHealthy = dbStatus === "connected" && redisStatus === "connected";
  
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "error",
    env: process.env.NODE_ENV,
    ts: new Date().toISOString(),
    services: { database: dbStatus, redis: redisStatus }
  });
});

app.use("/api/v1/auth",     authRoutes);
app.use("/api/v1/download", downloadRoutes);
app.use("/api/v1/users",    userRoutes);

// ── Error handling ──────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

export default app;
