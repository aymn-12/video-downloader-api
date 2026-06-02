import "dotenv/config";
import http          from "http";
import app           from "./app.js";
import { initWS }    from "./services/ws/ws.server.js";
import { logger }    from "./utils/logger.js";

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initWS(httpServer);

httpServer.listen(PORT, () => {
  logger.info(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);
});

process.on("unhandledRejection", (err) => {
  logger.error("Unhandled Rejection:", err);
  httpServer.close(() => process.exit(1));
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught Exception:", err);
  process.exit(1);
});
