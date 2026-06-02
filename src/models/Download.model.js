import mongoose from "mongoose";

const downloadSchema = new mongoose.Schema(
  {
    user:       { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    url:        { type: String, required: true },
    platform:   { type: String, default: "other" },
    title:      { type: String },
    thumbnail:  { type: String },
    duration:   { type: Number },
    format:     { type: String, default: "mp4" },
    quality:    { type: String, default: "best" },
    fileSize:   { type: Number },
    status:     {
      type:    String,
      enum:    ["pending", "processing", "done", "failed"],
      default: "pending",
    },
    jobId:      { type: String },
    progress:   { type: Number, default: 0 },
    error:      { type: String },
    ip:         { type: String },
    userAgent:  { type: String },
  },
  { timestamps: true }
);

downloadSchema.index({ user: 1, createdAt: -1 });
downloadSchema.index({ status: 1 });
downloadSchema.index({ jobId: 1 });

export const Download = mongoose.model("Download", downloadSchema);
