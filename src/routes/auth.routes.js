import { Router }        from "express";
import {
  register, verifyEmail, resendOTP, login,
  refreshToken, forgotPassword, resetPassword,
  getMe, logout, getWsTicket
}                        from "../controllers/auth.controller.js";
import { protect }       from "../middlewares/auth.middleware.js";
import { csrfMiddleware }from "../middlewares/csrf.middleware.js";
import { authLimiter }   from "../middlewares/security/rateLimiter.js";
import { validateJoi }   from "../middlewares/validateJoi.js";
import {
  registerSchema, loginSchema, verifyEmailSchema,
  forgotPasswordSchema, resetPasswordSchema,
}                        from "../validations/auth.validation.js";
import { generateCsrfToken, setCsrfCookie } from "../utils/csrf.utils.js";

const router = Router();

// Public
router.get("/ws-ticket",         getWsTicket);
router.post("/register",         authLimiter, validateJoi(registerSchema),       register);
router.post("/verify-email",     authLimiter, validateJoi(verifyEmailSchema),     verifyEmail);
router.post("/resend-otp",       authLimiter,                                     resendOTP);
router.post("/login",            authLimiter, validateJoi(loginSchema),           login);
router.post("/forgot-password",  authLimiter, validateJoi(forgotPasswordSchema),  forgotPassword);
router.post("/reset-password",   authLimiter, validateJoi(resetPasswordSchema),   resetPassword);

// CSRF token endpoint (call once on app load)
router.get("/csrf-token", (req, res) => {
  const token = generateCsrfToken();
  setCsrfCookie(req, res, token);
  res.json({ success: true, csrfToken: token });
});

// Cookie-based (CSRF protected)
router.post("/refresh-token", csrfMiddleware, refreshToken);
router.post("/logout",        protect, csrfMiddleware, logout);

// Protected
router.get("/me", protect, getMe);

export default router;
