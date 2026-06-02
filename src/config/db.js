import mongoose      from "mongoose";
import { logger }    from "../utils/logger.js";

export const connectDB = async () => {
  try {
    mongoose.set("strictQuery", true);
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      maxPoolSize:      10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS:  45000,
    });
    logger.info(`MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    logger.error("MongoDB connection failed:", err.message);
    process.exit(1);
  }
};
