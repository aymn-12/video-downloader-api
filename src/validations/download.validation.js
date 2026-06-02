import { body } from "express-validator";

const SUPPORTED_QUALITIES = ["best", "1080p", "720p", "480p", "audio"];
const SUPPORTED_FORMATS   = ["mp4", "mp3", "webm"];

const blockAdultSites = async (url) => {
  try {
    const hostname = new URL(url).hostname;
    const res = await fetch(`https://family.cloudflare-dns.com/dns-query?name=${hostname}&type=A`, {
      headers: { accept: "application/dns-json" },
    });
    const data = await res.json();
    if (data.Answer && data.Answer.some((a) => a.data === "0.0.0.0")) {
      throw new Error("Adult content is not supported");
    }
  } catch (err) {
    if (err.message === "Adult content is not supported") throw err;
  }
  return true;
};

export const downloadRules = [
  body("url")
    .trim().notEmpty().withMessage("URL is required")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Must be a valid http/https URL")
    .custom(blockAdultSites),

  body("quality")
    .optional()
    .isString(),

  body("format")
    .optional()
    .isString(),
];

export const infoRules = [
  body("url")
    .trim().notEmpty().withMessage("URL is required")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Must be a valid URL")
    .custom(blockAdultSites),
];
