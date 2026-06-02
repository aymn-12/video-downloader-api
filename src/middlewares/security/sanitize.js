import { AppError } from "../../utils/AppError.js";

/** منع XSS بسيط في query params */
export const sanitizeQuery = (req, _res, next) => {
  for (const key of Object.keys(req.query)) {
    if (typeof req.query[key] === "string") {
      req.query[key] = req.query[key].replace(/<[^>]*>/g, "");
    }
  }
  next();
};

/** تحقق أن الـ URL ليس localhost أو IP داخلي (SSRF protection) */
export const blockSSRF = (req, _res, next) => {
  const url = req.body?.url || req.query?.url || "";
  if (!url) return next();

  try {
    const { hostname } = new URL(url);
    const blocked = [
      "localhost", "127.0.0.1", "0.0.0.0", "::1",
      /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./,
    ];
    const isBlocked = blocked.some((b) =>
      typeof b === "string" ? hostname === b : b.test(hostname)
    );
    if (isBlocked)
      return next(new AppError("Invalid URL", 400));
    next();
  } catch {
    next(new AppError("Invalid URL format", 400));
  }
};
