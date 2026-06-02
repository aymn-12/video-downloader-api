import crypto from "crypto";

export const CSRF_COOKIE_NAME = "csrf-token";
export const CSRF_HEADER_NAME = "x-csrf-token";

export const generateCsrfToken = () =>
  crypto.randomBytes(32).toString("hex");

export const setCsrfCookie = (req, res, token) => {
  const isLocalhost = req.hostname === "localhost" || req.hostname === "127.0.0.1";
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,      // JS must read it to send as header
    secure: !isLocalhost,
    sameSite: isLocalhost ? "lax" : "none",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

export const clearCsrfCookie = (req, res) => {
  const isLocalhost = req.hostname === "localhost" || req.hostname === "127.0.0.1";
  res.clearCookie(CSRF_COOKIE_NAME, {
    secure: !isLocalhost,
    sameSite: isLocalhost ? "lax" : "none",
  });
};
