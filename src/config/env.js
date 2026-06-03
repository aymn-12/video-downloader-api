import "dotenv/config";
import Joi from "joi";
import { logger } from "../utils/logger.js";

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid("development", "production", "test").default("development"),
  PORT: Joi.number().default(5000),
  MONGO_URI: Joi.string().required().description("MongoDB connection string"),
  REDIS_HOST: Joi.string().default("127.0.0.1"),
  REDIS_PORT: Joi.number().default(6379),
  JWT_SECRET: Joi.string().required().min(10).description("JWT Secret Key"),
  YTDLP_PATH: Joi.string().default("yt-dlp"),
  CLIENT_URL: Joi.string().default("http://localhost:3000")
}).unknown();

const { error, value: envVars } = envSchema.validate(process.env);

if (error) {
  logger.error(`[Environment Validation Error]: ${error.message}`);
  process.exit(1); // Fail fast
}

export const env = envVars;
