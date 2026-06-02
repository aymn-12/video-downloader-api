import { AppError } from "../utils/AppError.js";

export const validateJoi = (schema) => (req, res, next) => {
  const { error } = schema.validate(req.body, { abortEarly: false });
  if (error) {
    const messages = error.details.map((d) => d.message).join(", ");
    return next(new AppError(messages, 422));
  }
  next();
};
