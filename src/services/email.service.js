import nodemailer from "nodemailer";
import { logger } from "../utils/logger.js";

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST,
  port:   Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendEmail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.APP_NAME || "Video Downloader"}" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    logger.info(`[email] sent to ${to}: ${subject}`);
  } catch (err) {
    logger.error(`[email] failed to send to ${to}:`, err.message);
    throw err;
  }
};

export const verifyEmailTemplate = (otp) => ({
  subject: "تحقق من بريدك الإلكتروني",
  html: `
    <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;border:1px solid #eee;border-radius:8px">
      <h2 style="color:#111">تحقق من بريدك الإلكتروني</h2>
      <p>رمز التحقق الخاص بك:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#2563eb;margin:24px 0">${otp}</div>
      <p style="color:#666;font-size:13px">صالح لمدة 10 دقائق. لا تشاركه مع أحد.</p>
    </div>
  `,
});

export const resetPasswordTemplate = (otp) => ({
  subject: "إعادة تعيين كلمة المرور",
  html: `
    <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;border:1px solid #eee;border-radius:8px">
      <h2 style="color:#111">إعادة تعيين كلمة المرور</h2>
      <p>رمز التحقق لإعادة تعيين كلمة المرور:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#dc2626;margin:24px 0">${otp}</div>
      <p style="color:#666;font-size:13px">صالح لمدة 10 دقائق. إذا لم تطلب هذا، تجاهل الرسالة.</p>
    </div>
  `,
});
