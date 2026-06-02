import { WebSocketServer } from "ws";
import jwt                 from "jsonwebtoken";
import { logger }          from "../../utils/logger.js";

/** Map<userId, Set<WebSocket>> */
const clients = new Map();

export const initWS = (httpServer) => {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws, req) => {
    // Extract token from query string
    let userId = null;
    try {
      const url   = new URL(req.url, "http://placeholder");
      const token = url.searchParams.get("token");

      if (!token) throw new Error("No token");

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      userId = decoded.id?.toString();

      if (!userId) throw new Error("No user id in token");

    } catch (err) {
      // Reject BEFORE doing anything else
      ws.close(4001, "Unauthorized");
      return;   // ← critical: stop here
    }

    // From here the connection is authenticated
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(ws);
    logger.debug(`[ws] user ${userId} connected (${clients.get(userId).size} sockets)`);

    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });

    ws.on("close", () => {
      clients.get(userId)?.delete(ws);
      if (clients.get(userId)?.size === 0) clients.delete(userId);
      logger.debug(`[ws] user ${userId} disconnected`);
    });

    ws.on("error", (err) => logger.error("[ws] socket error:", err.message));
  });

  // heartbeat كل 30 ثانية
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30_000);

  wss.on("close", () => clearInterval(interval));
  logger.info("[ws] WebSocket server attached");
  return wss;
};

/**
 * أرسل رسالة لكل مقابس المستخدم
 * @param {string} userId
 * @param {object} payload
 */
export const notifyUser = (userId, payload) => {
  const sockets = clients.get(userId.toString());
  if (!sockets) return;
  const msg = JSON.stringify(payload);
  sockets.forEach((ws) => {
    if (ws.readyState === 1) ws.send(msg);  // 1 = OPEN
  });
};
