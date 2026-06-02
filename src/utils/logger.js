import winston              from "winston";
import DailyRotateFile      from "winston-daily-rotate-file";
import path                 from "path";

const { combine, timestamp, printf, colorize, errors } = winston.format;

const logFormat = printf(({ level, message, timestamp, stack }) =>
  `${timestamp} [${level}]: ${stack || message}`
);

export const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "warn" : "debug",
  format: combine(
    timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    errors({ stack: true }),
    logFormat
  ),
  transports: [
    new winston.transports.Console({
      format: combine(colorize(), timestamp({ format: "HH:mm:ss" }), logFormat),
      silent: process.env.NODE_ENV === "test",
    }),
    new DailyRotateFile({
      filename:     path.join("logs", "error-%DATE%.log"),
      datePattern:  "YYYY-MM-DD",
      level:        "error",
      maxFiles:     "14d",
      zippedArchive: true,
    }),
    new DailyRotateFile({
      filename:     path.join("logs", "combined-%DATE%.log"),
      datePattern:  "YYYY-MM-DD",
      maxFiles:     "7d",
      zippedArchive: true,
    }),
  ],
});
