import xss from "xss";

/**
 * Middleware to sanitize user input against Cross-Site Scripting (XSS)
 * Strips HTML tags and attributes from req.body, req.query, and req.params
 */
export const xssClean = (req, res, next) => {
  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  if (req.params) req.params = sanitize(req.params);
  next();
};

function sanitize(data) {
  if (typeof data === "string") {
    // xss() will escape or remove HTML tags
    return xss(data);
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitize(item));
  }
  if (typeof data === "object" && data !== null) {
    const cleanObj = {};
    for (const key in data) {
      cleanObj[key] = sanitize(data[key]);
    }
    return cleanObj;
  }
  return data;
}
