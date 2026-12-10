# Viddly — Video Downloader API

Viddly is the backend service behind [Snaptio](https://snaptio.vercel.app), a free
online video downloader. It extracts video metadata and formats with
[yt-dlp](https://github.com/yt-dlp/yt-dlp), streams or processes downloads,
merges high-resolution video and audio with FFmpeg, and reports progress in real
time over WebSocket. It also provides cookie-based authentication, per-user
download history, and interactive API documentation.

## Features

- **Multi-platform extraction** — YouTube, TikTok, Instagram, Facebook,
  X/Twitter, Pinterest, Vimeo, Dailymotion, and any other site supported by
  yt-dlp. YouTube uses Invidious first and falls back to yt-dlp or an optional
  extraction worker.
- **Normalized formats** — MP4 qualities, merged video + audio for 1080p and
  above, and audio-only M4A. Format metadata is cached in Redis for 30 minutes.
- **Flexible delivery** — direct CDN redirects, proxy streaming, synchronous
  server-side merging, and asynchronous processing with progress polling.
- **Job queue** — BullMQ workers process downloads from the `downloads` queue
  with retries and exponential backoff.
- **Live progress** — WebSocket events (`progress`, `done`, `failed`) plus a REST
  polling endpoint for async tasks.
- **Accounts** — JWT access token in an httpOnly cookie, hashed refresh tokens,
  CSRF double-submit protection, email OTP verification, and password reset.
- **History** — paginated download history and per-platform statistics for
  signed-in users.
- **Security** — Helmet, CORS allowlist, global/auth/download rate limits,
  response slowdown, HPP protection, XSS cleaning, Joi validation, request size
  limits, and SSRF blocking for user-supplied URLs.
- **Operations** — health check, Swagger UI, Winston logs with daily rotation,
  automatic temp-file cleanup, and a Docker image with yt-dlp and FFmpeg
  preinstalled.

## Tech stack

| Area        | Technology                                        |
| ----------- | ------------------------------------------------- |
| Runtime     | Bun (recommended) or Node.js                      |
| Framework   | Express 5                                         |
| Database    | MongoDB with Mongoose                             |
| Queue/cache | Redis, BullMQ, ioredis                            |
| Media       | yt-dlp, FFmpeg, Invidious (YouTube fallback)      |
| Realtime    | ws (WebSocket)                                    |
| Auth        | JSON Web Tokens, bcryptjs, httpOnly cookies, CSRF |
| Validation  | Joi, express-validator                            |
| Docs/logs   | Swagger UI, Winston                               |

## Requirements

- **Bun 1.x** (recommended) or **Node.js 20+**
- **MongoDB 6+**
- **Redis 7+**
- **yt-dlp** and **FFmpeg**

On Windows, `yt-dlp.exe` and `ffmpeg.exe` are included in the repository root and
are detected automatically. On Linux/macOS, install both and make sure they are
on `PATH` (or point `YTDLP_PATH` / `FFMPEG_PATH` at them). Keep yt-dlp up to date —
extractors change frequently.

## Getting started

```bash
# 1. Clone the repository
git clone https://github.com/aymn-12/video-downloader-api.git
cd video-downloader-api

# 2. Install dependencies
bun install
# or: npm install

# 3. Create your environment file
cp .env.example .env
# then edit MONGO_URI, JWT_SECRET, CLIENT_URL and SMTP settings

# 4. Make sure MongoDB and Redis are running

# 5. Start the API and the worker together
bun start
# or, with Node.js: npm run start:node
```

The API listens on [http://localhost:5000](http://localhost:5000):

- Health check: <http://localhost:5000/health>
- Swagger UI: <http://localhost:5000/api-docs>

On Windows you can also run `run-local.bat`, which checks MongoDB and Redis,
starts them if needed, and launches the API and worker.

### Running the processes separately

```bash
# API only, watch mode (Bun)
bun run dev
# API only, watch mode (Node)
npm run dev:node

# Worker only
bun run worker
# or
npm run worker:node
```

### Scripts

| Command               | Description                                      |
| --------------------- | ------------------------------------------------ |
| `bun start`           | Start API + worker via `index.ts` (Bun)          |
| `npm run start:node`  | Start API + worker via `start.js` (Node)         |
| `bun run dev`         | API only, watch mode (Bun)                       |
| `npm run dev:node`    | API only, watch mode (Node)                      |
| `npm run server:node` | API only (Node)                                  |
| `bun run worker`      | Worker only (Bun)                                |
| `npm run worker:node` | Worker only (Node)                               |

> `npm start` and `npm run dev` invoke Bun under the hood. Use the `:node`
> variants if Bun is not installed.

## Environment variables

Copy `.env.example` to `.env`. The most important values:

| Variable                   | Required | Default                     | Description                                              |
| -------------------------- | :------: | --------------------------- | -------------------------------------------------------- |
| `NODE_ENV`                 |    no    | `development`               | `development`, `production`, or `test`                   |
| `PORT`                     |    no    | `5000`                      | HTTP server port                                         |
| `MONGO_URI`                |   yes    | —                           | MongoDB connection string                                |
| `REDIS_URL`                |    no    | `redis://127.0.0.1:6379`    | Redis connection string (takes precedence)               |
| `REDIS_HOST` / `REDIS_PORT`|    no    | `127.0.0.1` / `6379`        | Redis host/port when `REDIS_URL` is not set              |
| `JWT_SECRET`               |   yes    | —                           | Signs access tokens and WebSocket tickets (min. 10 chars)|
| `CLIENT_URL`               |    no    | `http://localhost:3000`     | Comma-separated CORS allowlist                           |
| `TEMP_DIR`                 |    no    | `./temp/downloads`          | Directory for downloaded files                           |
| `FILE_TTL_MINUTES`         |    no    | `15`                        | Minutes before temporary files are deleted               |
| `RATE_LIMIT_WINDOW_MS`     |    no    | `900000`                    | Global rate-limit window (15 minutes)                    |
| `RATE_LIMIT_MAX`           |    no    | `200`                       | Max requests per window per IP                           |
| `DOWNLOAD_LIMIT_PER_HOUR`  |    no    | `10`                        | Downloads per hour per user or IP                        |
| `SMTP_HOST` / `SMTP_PORT`  |    no    | — / `587`                   | SMTP server for OTP and password-reset emails            |
| `SMTP_USER` / `SMTP_PASS`  |    no    | —                           | SMTP credentials                                         |
| `APP_NAME`                 |    no    | `Video Downloader`          | Sender name used in emails                               |
| `YTDLP_PATH`               |    no    | `yt-dlp`                    | Path to the yt-dlp binary                                |
| `FFMPEG_PATH`              |    no    | auto-detected               | Path to the FFmpeg binary                                |

Optional/advanced variables:

| Variable                 | Description                                                        |
| ------------------------ | ------------------------------------------------------------------ |
| `YOUTUBE_COOKIES`        | Cookie file contents, written to `cookies.txt` on startup          |
| `YOUTUBE_OAUTH2_TOKEN`   | Base64-encoded OAuth2 token for the yt-dlp YouTube plugin          |
| `POT_SERVICE_URL`        | PoToken service used to improve YouTube extraction                 |
| `EXTRACTION_WORKER_URL`  | Remote extraction worker fallback                                  |
| `WORKER_API_KEY`         | API key sent to the extraction worker                              |
| `RESIDENTIAL_PROXY`      | Proxy passed to yt-dlp for blocked/datacenter IPs                  |

Access-token lifetime is currently fixed at 15 minutes and refresh tokens last 7
days; `JWT_EXPIRES_IN`, `JWT_REFRESH_SECRET`, and `JWT_REFRESH_EXPIRES_IN` from
`.env.example` are kept for compatibility but are not read by the current code.

## API overview

Base URL: `/api/v1`. Authentication is cookie-based: `accessToken` (15 min) and
`refreshToken` (7 days, hashed in MongoDB). Login, register, and refresh also
return a CSRF token; send it in the `X-CSRF-Token` header on CSRF-protected
routes.

### Auth — `/api/v1/auth`

| Method | Path               | Description                                |
| ------ | ------------------ | ------------------------------------------ |
| POST   | `/register`        | Create an account                          |
| POST   | `/login`           | Log in and set auth cookies                |
| POST   | `/logout`          | Log out and clear cookies (CSRF)           |
| GET    | `/me`              | Current user                               |
| GET    | `/csrf-token`      | Issue a CSRF token                         |
| POST   | `/refresh-token`   | Rotate the session (CSRF)                  |
| POST   | `/verify-email`    | Verify an email with an OTP                |
| POST   | `/resend-otp`      | Resend the verification OTP                |
| POST   | `/forgot-password` | Request a password-reset OTP               |
| POST   | `/reset-password`  | Reset the password with an OTP             |
| GET    | `/ws-ticket`       | Short-lived (1 min) WebSocket ticket       |

### Downloads — `/api/v1/download`

| Method | Path                  | Description                                              |
| ------ | --------------------- | -------------------------------------------------------- |
| POST   | `/info`               | Fetch metadata and available formats (public, cached)    |
| POST   | `/start`              | Record a direct download in history (optional auth)      |
| GET    | `/proxy?url=...`      | Proxy or redirect a direct media URL                     |
| GET    | `/process?url=...`    | Download and merge on the server, then stream the file   |
| POST   | `/process-async`      | Start an async processing task, returns `taskId`         |
| GET    | `/progress/:taskId`   | Progress for an async task                               |
| GET    | `/file-task/:taskId`  | Download the file produced by an async task              |
| GET    | `/status/:downloadId` | Status of a stored download record                       |
| GET    | `/file/:downloadId`   | Stream a completed download file                         |
| GET    | `/thumbnail?url=...`  | Proxy and cache a thumbnail (24 h)                       |
| GET    | `/diagnose`           | Raw yt-dlp diagnostics for debugging                     |

### Users — `/api/v1/users` (auth required)

| Method | Path           | Description                              |
| ------ | -------------- | ---------------------------------------- |
| GET    | `/history`     | Paginated history (`page`, `limit`)      |
| DELETE | `/history/:id` | Delete a history item                    |
| GET    | `/stats`       | Download counts by platform and status   |

### WebSocket

Connect to `/ws` with a JWT or a short-lived ticket from `/auth/ws-ticket`:

```text
ws://localhost:5000/ws?token=<JWT_OR_TICKET>
```

Server events:

```jsonc
{ "type": "progress", "downloadId": "...", "progress": 42, "eta": "00:12", "speed": "3.2MB/s" }
{ "type": "done",     "downloadId": "...", "progress": 100, "title": "...", "fileSize": 12345678 }
{ "type": "failed",   "downloadId": "...", "error": "..." }
```

## How a download works

1. `POST /download/info` extracts metadata with yt-dlp (or Invidious for YouTube)
   and returns a normalized list of formats. Results are cached in Redis.
2. The client either downloads a direct format URL, or routes it through
   `/download/proxy`; formats that require merging use `/download/process`
   (synchronous) or `/download/process-async` (background task + progress
   polling).
3. Processed files are stored under `TEMP_DIR` and deleted automatically after
   `FILE_TTL_MINUTES`. Async task state is held in memory, so it does not survive
   a restart or scale across multiple instances.
4. Signed-in downloads are recorded and can be listed through `/users/history`.

## Project structure

```text
src/
├─ config/        # Environment validation, MongoDB, Redis, BullMQ, Swagger
├─ controllers/   # Auth, download, and user handlers
├─ middlewares/   # Auth, CSRF, validation, errors, rate limits, sanitizers
├─ models/        # Mongoose models (User, PendingUser, Download)
├─ routes/        # Express routers + Swagger annotations
├─ scripts/       # BullMQ worker entry point
├─ services/      # yt-dlp, Invidious, email, WebSocket, cache, cleanup
├─ utils/         # Helpers (JWT/OTP, CSRF, logging, NSFW filter, platform detection)
└─ validations/   # Joi request schemas
index.ts          # Bun launcher (API + worker)
start.js          # Node.js launcher (API + worker)
```

## Docker

A `Dockerfile` and `docker-compose.yml` are included. The image installs Python,
FFmpeg, yt-dlp, and aria2, and runs the API and worker as separate services with
MongoDB and Redis.

```bash
docker compose up --build
```

Before running, review the compose environment: the application reads
`MONGO_URI` (the compose file currently sets `MONGODB_URI`), and production
secrets must be set for `JWT_SECRET` and the mail/Redis services.

## Deployment notes

- Provide MongoDB, Redis, yt-dlp, and FFmpeg in the runtime environment. The
  included Docker image already does this.
- Use HTTPS in production: cookies use `Secure` and `SameSite=None` outside
  localhost, so plain HTTP will break authentication.
- Set `CLIENT_URL` to your frontend origin(s). The comma-separated list drives
  the CORS allowlist; `https://snaptio.vercel.app` is always allowed.
- Expose the WebSocket endpoint on the same origin as the API and make sure your
  proxy forwards upgrade requests.
- Run the API and worker against the same Redis instance so queued jobs and
  progress events are shared.
- For horizontal scaling, avoid relying on the in-memory `/download/process-async`
  task state or add a shared store; the BullMQ queue is the durable alternative.
- `GET /download/diagnose` exposes runtime details and is best disabled or
  protected in production.

## Disclaimer

This project is not affiliated with YouTube, TikTok, Instagram, Facebook,
X/Twitter, Pinterest, or any other platform. Download only content you own or
have permission to save, and respect each platform's terms of service and local
copyright law.
