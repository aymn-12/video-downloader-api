import { Router }                              from "express";
import { getHistory, deleteHistoryItem, getStats } from "../controllers/user.controller.js";
import { protect }                             from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protect);  // كل هذه الـ routes تحتاج auth

router.get("/history",         getHistory);
router.delete("/history/:id",  deleteHistoryItem);
router.get("/stats",           getStats);

export default router;
