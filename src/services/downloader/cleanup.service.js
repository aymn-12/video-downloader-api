import fs          from "fs";
import path        from "path";
import { logger }  from "../../utils/logger.js";

const TMPDIR = process.env.TEMP_DIR || "./temp/downloads";

export const scheduleDelete = (filePath, ttlMs = 15 * 60 * 1000) => {
  setTimeout(async () => {
    try {
      await fs.promises.unlink(filePath);
      logger.debug(`[cleanup] deleted: ${path.basename(filePath)}`);
    } catch (err) {
      if (err.code !== "ENOENT") logger.error("[cleanup]", err.message);
    }
  }, ttlMs);
};

/** احذف الملفات المنتهية الصلاحية عند بدء السيرفر */
export const cleanupExpiredFiles = async () => {
  try {
    const files = await fs.promises.readdir(TMPDIR);
    const now   = Date.now();
    const TTL   = Number(process.env.FILE_TTL_MINUTES || 15) * 60 * 1000;

    for (const file of files) {
      if (file === ".gitkeep") continue;
      const filePath = path.join(TMPDIR, file);
      const { mtimeMs } = await fs.promises.stat(filePath);
      if (now - mtimeMs > TTL) {
        await fs.promises.unlink(filePath);
        logger.debug(`[cleanup] startup: removed ${file}`);
      }
    }
  } catch (err) {
    logger.error("[cleanup] startup error:", err.message);
  }
};
