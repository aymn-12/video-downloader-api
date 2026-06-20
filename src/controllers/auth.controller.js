import jwt      from "jsonwebtoken";
import bcrypt   from "bcryptjs";
import { User }        from "../models/User.model.js";
import { PendingUser } from "../models/PendingUser.model.js";
import { generateOTP, hashOTP, isOTPExpired, generateRefreshToken } from "../utils/otp.utils.js";
import { generateCsrfToken, setCsrfCookie, clearCsrfCookie }        from "../utils/csrf.utils.js";
import { sendEmail, verifyEmailTemplate, resetPasswordTemplate }     from "../services/email.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError }     from "../utils/AppError.js";
import { logger }       from "../utils/logger.js";

// ── Token helpers ──────────────────────────────────────────
const generateAccessToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "15m" });

const attachCookies = async (req, res, user) => {
  const accessToken  = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken();

  user.refreshToken = hashOTP(refreshToken);
  await user.save({ validateBeforeSave: false });

  const isLocalhost = req.hostname === "localhost" || req.hostname === "127.0.0.1";
  const cookieBase  = {
    httpOnly: true,
    secure:   !isLocalhost,
    sameSite: isLocalhost ? "lax" : "none",
  };

  res.cookie("accessToken",  accessToken,  { ...cookieBase, path: "/", maxAge: 15 * 60 * 1000 });
  res.cookie("refreshToken", refreshToken, { ...cookieBase, maxAge: 7 * 24 * 60 * 60 * 1000 });

  const csrfToken = generateCsrfToken();
  setCsrfCookie(req, res, csrfToken);

  return { csrfToken, accessToken };
};

// ── POST /api/v1/auth/register ─────────────────────────────
export const register = asyncHandler(async (req, res, next) => {
  const { name: reqName, email, password } = req.body;

  const userExists = await User.findOne({ email });
  if (userExists)
    return next(new AppError("Email already registered", 409));

  const name         = reqName || "VD-" + Math.floor(100000 + Math.random() * 900000);
  const hashedPass   = await bcrypt.hash(password, 12);

  const user = await User.create({
    name,
    email,
    password:   hashedPass,
    isVerified: true,
  });

  logger.info("[auth] user registered", { email });

  const { csrfToken, accessToken } = await attachCookies(req, res, user);

  res.status(201).json({
    success: true,
    message: "Account created successfully.",
    token: accessToken,
    csrfToken,
    data: { _id: user._id, name: user.name, email: user.email, role: user.role },
  });
});

// ── POST /api/v1/auth/verify-email ─────────────────────────
export const verifyEmail = asyncHandler(async (req, res, next) => {
  const { email, otp } = req.body;
  const pending = await PendingUser.findOne({ email });

  if (!pending)
  if (!pending)
    return next(new AppError("Verification request expired or not found", 404));
  if (isOTPExpired(pending.otpExpires))
    return next(new AppError("Verification code expired", 400));

  if (hashOTP(otp) !== pending.otp) {
    pending.attempts += 1;
    if (pending.attempts >= 5) {
      await PendingUser.deleteOne({ email });
      return next(new AppError("Too many attempts. Please register again.", 400));
    }
    await pending.save();
    return next(new AppError(`Invalid verification code. Remaining attempts: ${5 - pending.attempts}`, 400));
  }

  const user = await User.create({
    name:       pending.name,
    email:      pending.email,
    password:   pending.password,
    isVerified: true,
  });

  await PendingUser.deleteOne({ email });
  logger.info("[auth] email verified", { email });

  const { csrfToken, accessToken } = await attachCookies(req, res, user);

  res.status(201).json({
    success: true,
    message: "Email verified successfully.",
    token: accessToken,
    csrfToken,
    data: { _id: user._id, name: user.name, email: user.email, role: user.role },
  });
});

// ── POST /api/v1/auth/resend-otp ───────────────────────────
export const resendOTP = asyncHandler(async (req, res, next) => {
  const { email } = req.body;
  const pending = await PendingUser.findOne({ email });

  if (!pending)
    return next(new AppError("Verification request not found", 404));

  const otp          = generateOTP();
  pending.otp        = hashOTP(otp);
  pending.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  pending.attempts   = 0;
  await pending.save();

  await sendEmail({ to: email, ...verifyEmailTemplate(otp) });
  res.json({ success: true, message: "Verification code resent." });
});

// ── POST /api/v1/auth/login ────────────────────────────────
export const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+password");

  if (!user) {
    const pending = await PendingUser.findOne({ email });
    if (pending && (await bcrypt.compare(password, pending.password))) {
      return next(new AppError("Please verify your email first", 403));
    }
    logger.warn("[auth] failed login", { email });
    return next(new AppError("Invalid email or password", 401));
  }

  if (!(await bcrypt.compare(password, user.password))) {
    logger.warn("[auth] failed login", { email });
    return next(new AppError("Invalid email or password", 401));
  }

  if (!user.isVerified)
    return next(new AppError("Please verify your email first", 403));

  const { csrfToken, accessToken } = await attachCookies(req, res, user);

  logger.info("[auth] login success", { email });

  res.json({
    success: true,
    message: "Logged in successfully.",
    token: accessToken,
    csrfToken,
    data: { _id: user._id, name: user.name, email: user.email, role: user.role },
  });
});

// ── POST /api/v1/auth/refresh-token ───────────────────────
export const refreshToken = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.refreshToken;
  if (!token) return next(new AppError("Refresh token missing", 401));

  const user = await User.findOne({ refreshToken: hashOTP(token) }).select("+refreshToken");
  if (!user) return next(new AppError("Invalid session", 401));

  const { csrfToken, accessToken } = await attachCookies(req, res, user);
  res.json({ success: true, token: accessToken, csrfToken });
});

// ── POST /api/v1/auth/forgot-password ─────────────────────
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // دائماً نرد بنفس الرسالة (منع user enumeration)
  const msg = "If this email exists in our system, we have sent a code to it.";
  if (!user) return res.json({ success: true, message: msg });

  const otp = generateOTP();
  user.resetOtp        = hashOTP(otp);
  user.resetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  await sendEmail({ to: email, ...resetPasswordTemplate(otp) });
  logger.info("[auth] forgot password", { email });

  res.json({ success: true, message: msg });
});

// ── POST /api/v1/auth/reset-password ──────────────────────
export const resetPassword = asyncHandler(async (req, res, next) => {
  const { email, otp, newPassword } = req.body;
  const user = await User.findOne({ email }).select("+resetOtp +resetOtpExpires");

  if (!user) return next(new AppError("User not found", 404));
  if (isOTPExpired(user.resetOtpExpires)) {
    user.resetOtp = user.resetOtpExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return next(new AppError("Verification code expired", 400));
  }

  if (hashOTP(otp) !== user.resetOtp) {
    user.attempts += 1;
    if (user.attempts >= 5) {
      user.resetOtp = user.resetOtpExpires = undefined;
      user.attempts = 0;
      await user.save({ validateBeforeSave: false });
      return next(new AppError("Too many attempts. Please request a new code.", 400));
    }
    await user.save({ validateBeforeSave: false });
    return next(new AppError(`Invalid verification code. Remaining attempts: ${5 - user.attempts}`, 400));
  }

  user.password        = await bcrypt.hash(newPassword, 12);
  user.resetOtp        = user.resetOtpExpires = undefined;
  user.attempts        = 0;
  user.refreshToken    = undefined; // إلغاء كل الجلسات القديمة
  await user.save({ validateBeforeSave: false });

  logger.info("[auth] password reset", { email });
  res.json({ success: true, message: "Password changed successfully." });
});

// ── GET /api/v1/auth/me ────────────────────────────────────
export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: req.user });
});

// ── POST /api/v1/auth/logout ───────────────────────────────
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    await User.findOneAndUpdate(
      { refreshToken: hashOTP(token) },
      { $unset: { refreshToken: "" } }
    );
  }

  const isLocalhost = req.hostname === "localhost" || req.hostname === "127.0.0.1";
  const clearOpts   = { secure: !isLocalhost, sameSite: isLocalhost ? "lax" : "none" };

  res.clearCookie("accessToken",  { ...clearOpts, path: "/" });
  res.clearCookie("refreshToken",  clearOpts);
  clearCsrfCookie(req, res);

  logger.info("[auth] logout", { userId: req.user?._id });
  res.json({ success: true, message: "تم تسجيل الخروج بنجاح." });
});

// ── GET /api/v1/auth/ws-ticket ─────────────────────────────────
export const getWsTicket = asyncHandler(async (req, res) => {
  const id = req.user ? req.user._id.toString() : "guest";
  const ticket = jwt.sign({ id, role: req.user?.role || "user" }, process.env.JWT_SECRET, { expiresIn: "1m" });
  res.json({ success: true, ticket });
});
