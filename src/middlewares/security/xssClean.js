import xss from "xss";

/**
 * Middleware to sanitize user input against Cross-Site Scripting (XSS)
 * Strips HTML tags and attributes from req.body, req.query, and req.params
 */
export const xssClean = (req, res, next) => {
  try {
    if (req.body) sanitizeObject(req.body);
    if (req.query) sanitizeObject(req.query);
    if (req.params) sanitizeObject(req.params);
  } catch (err) {
    // Fail silently if an object is deeply frozen to prevent server crashes
  }
  next();
};

function sanitizeObject(obj) {
  if (typeof obj === "object" && obj !== null) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        // Only sanitize actual strings
        obj[key] = xss(obj[key]);
      } else if (typeof obj[key] === "object") {
        // Recurse into nested objects/arrays
        sanitizeObject(obj[key]);
      }
    }
  }
}
