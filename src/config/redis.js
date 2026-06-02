import { Redis }   from "ioredis";
import { logger }  from "../utils/logger.js";

export const redis = new Redis({
  host:                   process.env.REDIS_HOST || "127.0.0.1",
  port:                   Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest:   null,
  enableReadyCheck:       false,
  lazyConnect:            true,
});

redis.on("connect",  () => logger.info("Redis connected"));
redis.on("error",    (err) => logger.error("Redis error:", err.message));
