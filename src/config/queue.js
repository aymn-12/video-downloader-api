import { Queue }   from "bullmq";
import { redis }   from "./redis.js";

export const downloadQueue = new Queue("downloads", {
  connection: redis,
  defaultJobOptions: {
    attempts:     3,
    backoff:      { type: "exponential", delay: 3000 },
    removeOnComplete: { count: 100 },
    removeOnFail:     { count: 50 },
  },
});
