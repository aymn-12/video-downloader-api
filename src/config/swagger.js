import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { env } from "./env.js";

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Viddly Enterprise API",
      version: "1.0.0",
      description: "API documentation for the Viddly video downloader backend. Features robust rate limiting, queued downloads via BullMQ, and secure video processing.",
      contact: {
        name: "Viddly Support",
      },
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}/api/v1`,
        description: "Development Server",
      },
      {
        url: "https://api.viddly.space/api/v1",
        description: "Production Server",
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  // Look for swagger JSDoc comments in all route files
  apis: ["./src/routes/*.js"],
};

const specs = swaggerJsdoc(options);

export const setupSwagger = (app) => {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(specs, { explorer: true }));
};
