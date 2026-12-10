import { Redis }   from "ioredis";
import { logger }  from "../utils/logger.js";

const redisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
};

export const redis = process.env.REDIS_URL 
  ? new Redis(process.env.REDIS_URL, redisOptions)
  : new Redis({
      host: process.env.REDIS_HOST || "127.0.0.1",
      port: Number(process.env.REDIS_PORT) || 6379,
      ...redisOptions
    });

redis.on("connect",  () => logger.info("Redis connected"));
redis.on("error",    (err) => logger.error("Redis error:", err.message));

redis.connect().catch((err) => logger.warn(`[Redis] Connect warning: ${err.message}`));
