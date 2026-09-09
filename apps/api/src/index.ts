import { createApp } from "./app";
import { config } from "./config";
import { logger } from "./lib/logger";

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(`🚀 API Server running on port http://localhost:${config.PORT} [${config.NODE_ENV}]`);
});

// Graceful shutdown
const shutdown = () => {
  logger.info("Gracefully stopping API server...");
  server.close(() => {
    logger.info("HTTP server closed.");
    process.exit(0);
  });
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
