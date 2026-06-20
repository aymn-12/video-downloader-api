import Joi from "joi";

const passwordRule = Joi.string()
  .min(8)
  .pattern(/^(?=.*[a-zA-Z])(?=.*[0-9])/)
  .required()
  .messages({
    "string.min":           "Password must be at least 8 characters",
    "string.pattern.base":  "Password must contain at least one letter and one number",
    "any.required":         "Password is required",
  });

export const registerSchema = Joi.object({
  name: Joi.string().min(2).max(50).required().messages({
    "string.min": "Name must be at least 2 characters",
    "string.max": "Name must not exceed 50 characters",
    "any.required": "Name is required",
  }),
  email: Joi.string().email().required().messages({
    "string.email": "Invalid email address",
    "any.required": "Email is required",
  }),
  password: passwordRule,
});

export const loginSchema = Joi.object({
  email:    Joi.string().email().required(),
  password: Joi.string().required(),
});

export const verifyEmailSchema = Joi.object({
  email: Joi.string().email().required(),
  otp:   Joi.string().length(6).pattern(/^[0-9]+$/).required().messages({
    "string.length":        "Verification code must be 6 digits",
    "string.pattern.base":  "Verification code must contain only digits",
  }),
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

export const resetPasswordSchema = Joi.object({
  email:       Joi.string().email().required(),
  otp:         Joi.string().length(6).pattern(/^[0-9]+$/).required(),
  newPassword: passwordRule,
});
