import { redis } from "../src/config/redis.js";

async function run() {
  await redis.flushall();
  console.log("Redis cache flushed successfully!");
  process.exit(0);
}
run();
