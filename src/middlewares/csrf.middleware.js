import crypto from "crypto";
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from "../utils/csrf.utils.js";
import { logger } from "../utils/logger.js";

export const csrfMiddleware = (req, res, next) => {
  const tokenFromCookie = req.cookies[CSRF_COOKIE_NAME];
  const tokenFromHeader = req.headers[CSRF_HEADER_NAME];

  if (!tokenFromCookie) {
    logger.warn("[csrf] missing cookie", { ip: req.ip, path: req.path });
    return res.status(403).json({ success: false, message: "رمز الحماية مفقود. يرجى تسجيل الدخول مجدداً." });
  }

  const cookieBuf = Buffer.from(tokenFromCookie || "", "utf8");
  const headerBuf = Buffer.from(tokenFromHeader || "", "utf8");

  const isValid =
    cookieBuf.length === headerBuf.length &&
    crypto.timingSafeEqual(cookieBuf, headerBuf);

  if (!isValid) {
    logger.warn("[csrf] token mismatch", { ip: req.ip, path: req.path });
    return res.status(403).json({ success: false, message: "رمز الحماية غير صحيح." });
  }

  next();
};
