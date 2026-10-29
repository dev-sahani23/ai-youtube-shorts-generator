import express, { type Request, type Response, type NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import { RedisStore } from "connect-redis";
import { Redis } from "ioredis";
import crypto from "crypto";
import { ForbiddenError, NotFoundError } from "@youtube-short/shared";
import { config } from "./config/index.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import healthRouter from "./routes/health.js";
import docsRouter from "./routes/docs.js";
import authRouter from "./routes/auth.js";
import dashboardRouter from "./routes/dashboard.js";
import presetsRouter from "./routes/presets.js";
import sourceVideosRouter from "./routes/sourceVideos.js";
import shortsRouter from "./routes/shorts.js";
import mediaRouter from "./routes/media.js";
import youtubeRouter from "./routes/youtube.js";

export function createApp() {
  const app = express();

  // 1. Request ID tracking
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqId = (req.headers["x-request-id"] as string) ?? crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader("X-Request-Id", reqId);
    next();
  });

  // 2. Security Headers (configured to allow media streaming & cross-origin previews)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false,
    })
  );

  // 3. Strict CORS
  app.use(
    cors({
      origin: config.CORS_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-CSRF-Token"],
    })
  );

  // 3.5. Health probes (Liveness & Readiness bypass sessions and rate limits)
  app.use("/api", healthRouter);

  // 4. CSRF Protection for Session Auth (Origin Verification on Mutating Methods)
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const mutatingMethods = ["POST", "PUT", "PATCH", "DELETE"];
    if (mutatingMethods.includes(req.method)) {
      const origin = req.headers.origin ?? req.headers.referer;
      if (origin && !origin.startsWith(config.CORS_ORIGIN)) {
        next(new ForbiddenError("Cross-Site Request Forgery (CSRF) origin verification failed"));
        return;
      }
    }
    next();
  });

  // 5. Body Parsers with limits
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  // 6. Session Store with Redis (Adapting ioredis to connect-redis expectations)
  let redisClient: Redis | null = null;
  try {
    redisClient = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
  } catch (err: unknown) {
    console.warn("Redis client initialization warning:", err);
  }

  const sessionStore = redisClient
    ? new RedisStore({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        client: {
          get: (key: string) => redisClient!.get(key),
          set: (key: string, val: string, options?: { expiration?: { type: string; value: number } }) => {
            if (options?.expiration?.type === "EX") {
              return redisClient!.set(key, val, "EX", options.expiration.value);
            }
            return redisClient!.set(key, val);
          },
          del: (keys: string | string[]) => redisClient!.del(Array.isArray(keys) ? keys : [keys]),
          mget: (keys: string[]) => redisClient!.mget(keys),
          mGet: (keys: string[]) => redisClient!.mget(keys),
          expire: (key: string, ttl: number) => redisClient!.expire(key, ttl),
          ttl: (key: string) => redisClient!.ttl(key),
          scanIterator: async function* (options?: { MATCH?: string; COUNT?: number }) {
            let cursor = "0";
            const match = options?.MATCH ?? "*";
            const count = options?.COUNT ?? 100;
            do {
              const [nextCursor, keys] = await redisClient!.scan(cursor, "MATCH", match, "COUNT", count);
              cursor = nextCursor;
              if (keys.length > 0) {
                yield keys;
              }
            } while (cursor !== "0");
          },
        } as any,
        prefix: "sess:",
      })
    : undefined;

  app.use(
    session({
      ...(sessionStore ? { store: sessionStore } : {}),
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

  // 7. Global API Rate Limiter
  app.use("/api", apiLimiter);

  // 8. Registered Routes
  app.use("/api", docsRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/subtitle-presets", presetsRouter);
  app.use("/api/source-videos", sourceVideosRouter);
  app.use("/api/shorts", shortsRouter);
  app.use("/api/media", mediaRouter);
  app.use("/api/youtube", youtubeRouter);

  // 9. 404 Handler
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
  });

  // 10. Centralized Error Handler
  app.use(errorHandler);

  return app;
}
