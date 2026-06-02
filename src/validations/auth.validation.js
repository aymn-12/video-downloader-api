import Joi from "joi";

const passwordRule = Joi.string()
  .min(8)
  .pattern(/^(?=.*[a-zA-Z])(?=.*[0-9])/)
  .required()
  .messages({
    "string.min":           "كلمة المرور يجب أن تكون 8 أحرف على الأقل",
    "string.pattern.base":  "كلمة المرور يجب أن تحتوي على حرف ورقم",
    "any.required":         "كلمة المرور مطلوبة",
  });

export const registerSchema = Joi.object({
  name: Joi.string().min(2).max(50).required().messages({
    "string.min": "الاسم يجب أن يكون حرفين على الأقل",
    "string.max": "الاسم يجب أن لا يتجاوز 50 حرف",
    "any.required": "الاسم مطلوب",
  }),
  email: Joi.string().email().required().messages({
    "string.email": "بريد إلكتروني غير صالح",
    "any.required": "البريد الإلكتروني مطلوب",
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
    "string.length":        "رمز التحقق يجب أن يكون 6 أرقام",
    "string.pattern.base":  "رمز التحقق أرقام فقط",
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
