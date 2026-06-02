import mongoose from "mongoose";

const pendingUserSchema = new mongoose.Schema(
  {
    name:       { type: String, required: true },
    email:      { type: String, required: true, unique: true },
    password:   { type: String, required: true },
    otp:        { type: String, required: true },
    otpExpires: { type: Date,   required: true },
    attempts:   { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Auto-delete after 10 minutes (TTL index)
pendingUserSchema.index({ createdAt: 1 }, { expireAfterSeconds: 600 });

export const PendingUser = mongoose.model("PendingUser", pendingUserSchema);
