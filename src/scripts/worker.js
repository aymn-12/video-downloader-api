import "dotenv/config";
import { Worker }          from "bullmq";
import { redis }           from "../config/redis.js";
import { connectDB }       from "../config/db.js";
import { downloadVideo }   from "../services/downloader/ytdlp.service.js";
import { scheduleDelete }  from "../services/downloader/cleanup.service.js";
import { Download }        from "../models/Download.model.js";
import { notifyUser }      from "../services/ws/ws.server.js";
import { logger }          from "../utils/logger.js";

await connectDB();

const TTL = Number(process.env.FILE_TTL_MINUTES || 15) * 60 * 1000;

const worker = new Worker(
  "downloads",
  async (job) => {
    const { url, quality, format, downloadId, userId } = job.data;

    const notify = (type, payload) =>
      notifyUser(userId, { type, downloadId, ...payload });

    await Download.findByIdAndUpdate(downloadId, { status: "processing", progress: 0 });
    notify("progress", { progress: 0, status: "processing" });

    const { filePath, title, fileSize } = await downloadVideo(
      url,
      { quality, format },
      async (progress, eta, speed) => {
        await job.updateProgress(progress);
        await Download.findByIdAndUpdate(downloadId, { progress });
        notify("progress", { progress, eta, speed, status: "processing" });
      }
    );

    scheduleDelete(filePath, TTL);

    await Download.findByIdAndUpdate(downloadId, {
      status:   "done",
      progress: 100,
      title,
      fileSize,
      filePath,
    });

    notify("done", { progress: 100, title, fileSize, status: "done" });
    logger.info(`[worker] job ${job.id} done | ${title}`);

    return { filePath, title };
  },
  {
    connection:  redis,
    concurrency: 3,
  }
);

worker.on("failed", async (job, err) => {
  logger.error(`[worker] job ${job?.id} failed: ${err.message}`);
  if (job?.data?.downloadId) {
    await Download.findByIdAndUpdate(job.data.downloadId, {
      status: "failed",
      error:  err.message,
    });
    notifyUser(job.data.userId, {
      type:       "failed",
      downloadId: job.data.downloadId,
      error:      err.message,
    });
  }
});

logger.info("[worker] running — waiting for jobs (concurrency: 3)");
