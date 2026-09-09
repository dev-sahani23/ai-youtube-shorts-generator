import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import { RedisStore } from "connect-redis";
import { Redis } from "ioredis";
import { config } from "./config";
import { errorHandler } from "./middleware/errorHandler";
import { apiLimiter } from "./middleware/rateLimit";
import healthRouter from "./routes/health";
import authRouter from "./routes/auth";
import sourceVideosRouter from "./routes/sourceVideos";
import shortsRouter from "./routes/shorts";
import youtubeRouter from "./routes/youtube";
import uploadsRouter from "./routes/uploads";
import { NotFoundError } from "./lib/errors";

export function createApp() {
  const app = express();

  // 1. Security Headers
  app.use(helmet());

  // 2. CORS
  app.use(
    cors({
      origin: config.CORS_ORIGIN,
      credentials: true,
    })
  );

  // 3. Body parsers with limits
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  // 4. Session Store with Redis
  let redisClient: Redis | null = null;
  try {
    redisClient = new Redis(config.REDIS_URL);
  } catch (err) {
    console.warn("Redis client initialization warning:", err);
  }

  const sessionStore = redisClient
    ? new RedisStore({
        client: redisClient,
        prefix: "sess:",
      })
    : undefined;

  app.use(
    session({
      store: sessionStore,
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: config.NODE_ENV === "production",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      },
    })
  );

  // 5. Global Rate Limiter
  app.use("/api", apiLimiter);

  // 6. Routes
  app.use("/api", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/source-videos", sourceVideosRouter);
  app.use("/api/shorts", shortsRouter);
  app.use("/api/youtube", youtubeRouter);
  app.use("/api/uploads", uploadsRouter);

  // 7. 404 Handler
  app.use((req, _res, next) => {
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
  });

  // 8. Centralized Error Handler
  app.use(errorHandler);

  return app;
}
