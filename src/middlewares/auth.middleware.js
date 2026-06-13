import jwt          from "jsonwebtoken";
import { User }     from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const protect = asyncHandler(async (req, _res, next) => {
  // Cookie first (production), Bearer fallback (API clients / testing)
  const token =
    req.cookies?.accessToken ||
    req.headers.authorization?.split(" ")[1];

  if (!token) return next(new AppError("يرجى تسجيل الدخول أولاً", 401));

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user    = await User.findById(decoded.id).lean();

  if (!user)          return next(new AppError("المستخدم غير موجود", 401));
  if (!user.isVerified) return next(new AppError("يرجى التحقق من البريد الإلكتروني", 403));

  req.user = user;
  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token =
    req.cookies?.accessToken ||
    req.headers.authorization?.split(" ")[1];

  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).lean();
  } catch { /* expired or invalid — continue as guest */ }
  next();
});
