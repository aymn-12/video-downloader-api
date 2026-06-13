import { Download }   from "../models/Download.model.js";
import { User }       from "../models/User.model.js";
import { AppError }   from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// GET /api/v1/users/history
export const getHistory = asyncHandler(async (req, res) => {
  const page  = Math.max(1,  parseInt(req.query.page  || "1"));
  const limit = Math.min(50, parseInt(req.query.limit || "20"));
  const skip  = (page - 1) * limit;

  const [data, total] = await Promise.all([
    Download.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select("-ip -userAgent -updatedAt -__v")
      .lean(),
    Download.countDocuments({ user: req.user._id }),
  ]);

  res.json({
    status: "success",
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

// DELETE /api/v1/users/history/:id
export const deleteHistoryItem = asyncHandler(async (req, res, next) => {
  const record = await Download.findOneAndDelete({
    _id:  req.params.id,
    user: req.user._id,
  });
  if (!record) return next(new AppError("Record not found", 404));
  res.json({ status: "success", message: "Deleted" });
});

// GET /api/v1/users/stats
export const getStats = asyncHandler(async (req, res) => {
  const [total, byPlatform, byStatus] = await Promise.all([
    Download.countDocuments({ user: req.user._id }),
    Download.aggregate([
      { $match: { user: req.user._id } },
      { $group: { _id: "$platform", count: { $sum: 1 } } },
      { $sort:  { count: -1 } },
    ]),
    Download.aggregate([
      { $match: { user: req.user._id } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    status: "success",
    data: { total, byPlatform, byStatus, downloadCount: req.user.downloadCount },
  });
});
