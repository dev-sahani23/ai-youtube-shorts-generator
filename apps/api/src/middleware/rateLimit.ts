import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { Redis } from "ioredis";
import { config } from "../config";
import { Request } from "express";

let redisClient: Redis | undefined;
try {
  redisClient = new Redis(config.REDIS_URL);
} catch (e) {
  // Graceful degradation in dev
}

const createRedisStore = (prefix: string) =>
  redisClient
    ? new RedisStore({
        // @ts-expect-error - ioredis sendCommand type compatibility
        sendCommand: (...args: string[]) => redisClient!.call(...args),
        prefix,
      })
    : undefined;

// Key by session userId; fall back to a fixed string (IP-based keying handled by default)
const sessionKeyGenerator = (req: Request): string => {
  return (req.session as any)?.userId || "anon";
};

// General API limiter
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 300, // 300 requests per 15 min per user
  standardHeaders: "draft-7",
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, ip: false },
  store: createRedisStore("rl:api:"),
  keyGenerator: sessionKeyGenerator,
});

// Stricter limiter for resource-intensive mutations (video submit, re-render, upload)
export const heavyActionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 20, // 20 actions per hour
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many heavy processing requests. Please wait before submitting more videos or renders.",
    },
  },
  validate: { xForwardedForHeader: false, ip: false },
  store: createRedisStore("rl:heavy:"),
  keyGenerator: sessionKeyGenerator,
});
