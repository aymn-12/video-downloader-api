import { logger }    from "../utils/logger.js";
import { AppError }  from "../utils/AppError.js";

const handleMongooseDuplicate = (err) => {
  const field = Object.keys(err.keyValue)[0];
  return new AppError(`${field} already exists`, 409);
};

const handleMongooseValidation = (err) => {
  const messages = Object.values(err.errors).map((e) => e.message);
  return new AppError(messages.join(", "), 400);
};

const handleJWT = () => new AppError("Invalid token", 401);
const handleJWTExpired = () => new AppError("Token expired, please login again", 401);

export const errorHandler = (err, req, res, _next) => {
  let error = err;

  if (err.code === 11000)            error = handleMongooseDuplicate(err);
  if (err.name === "ValidationError") error = handleMongooseValidation(err);
  if (err.name === "JsonWebTokenError") error = handleJWT();
  if (err.name === "TokenExpiredError") error = handleJWTExpired();

  const statusCode = error.statusCode || 500;
  const message    = error.isOperational ? error.message : "Something went wrong";

  if (statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} — ${err.message}`, { stack: err.stack });
  }

  res.status(statusCode).json({
    status:  statusCode < 500 ? "fail" : "error",
    message,
    ...(process.env.NODE_ENV === "development" && {
      stack: err.stack,
      raw:   err,
    }),
  });
};
