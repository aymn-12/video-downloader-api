import mongoose  from "mongoose";
import bcrypt    from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name:              { type: String, required: true, trim: true, maxlength: 50 },
    email:             { type: String, required: true, unique: true, lowercase: true, trim: true },
    password:          { type: String, required: true, minlength: 8, select: false },
    role:              { type: String, enum: ["user", "admin"], default: "user" },
    isActive:          { type: Boolean, default: true, select: false },
    downloadCount:     { type: Number, default: 0 },
    lastDownloadAt:    { type: Date },
    isVerified:        { type: Boolean, default: false },
    refreshToken:      { type: String, select: false },
    resetOtp:          { type: String, select: false },
    resetOtpExpires:   { type: Date, select: false },
    attempts:          { type: Number, default: 0 },
  },
  { timestamps: true }
);


userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  if (this.password.startsWith("$2a$") || this.password.startsWith("$2b$")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

// حذف كلمة المرور من أي query
userSchema.pre(/^find/, function () {
  this.find({ isActive: { $ne: false } });
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

export const User = mongoose.model("User", userSchema);
