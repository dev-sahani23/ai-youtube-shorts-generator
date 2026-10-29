import { createApp } from "./app.js";
import { config } from "./config/index.js";
import { logger } from "./lib/logger.js";
import { disconnectDb } from "@youtube-short/shared";

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(`🚀 API Server running on port http://localhost:${config.PORT} [${config.NODE_ENV}]`);
});

// Graceful shutdown
const shutdown = async () => {
  logger.info("Gracefully stopping API server...");
  server.close(async () => {
    logger.info("HTTP server closed.");
    await disconnectDb();
    process.exit(0);
  });
};

process.on("SIGTERM", () => {
  void shutdown();
});
process.on("SIGINT", () => {
  void shutdown();
});
