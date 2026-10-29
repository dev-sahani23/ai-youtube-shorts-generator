import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { Redis } from "ioredis";
import type { Request } from "express";
import { config } from "../config/index.js";

let redisClient: Redis | undefined;
try {
  redisClient = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
} catch {
  // Graceful fallback to memory store
}

function makeStore(prefix: string) {
  if (!redisClient || config.NODE_ENV === "test") return undefined;
  return new RedisStore({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    sendCommand: async (command: string, ...args: string[]): Promise<any> => {
      return (redisClient as unknown as { call: (cmd: string, ...a: string[]) => Promise<unknown> }).call(command, ...args);
    },
    prefix,
  });
}

const sessionKeyGenerator = (req: Request): string => {
  return req.session?.userId ?? req.ip ?? "anon";
};

// General API limiter
const apiStore = makeStore("rl:api:");
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.NODE_ENV === "test" ? 10000 : 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  ...(apiStore ? { store: apiStore } : {}),
  keyGenerator: sessionKeyGenerator,
});

// Stricter limiter for heavy mutations
const heavyStore = makeStore("rl:heavy:");
export const heavyActionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: config.NODE_ENV === "test" ? 10000 : 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many heavy processing requests. Please wait before submitting more videos or renders.",
    },
  },
  validate: { xForwardedForHeader: false, default: false },
  ...(heavyStore ? { store: heavyStore } : {}),
  keyGenerator: sessionKeyGenerator,
});

// Auth Limiter
const authStore = makeStore("rl:auth:");
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.NODE_ENV === "test" ? 10000 : 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Please try again later.",
    },
  },
  validate: { xForwardedForHeader: false, default: false },
  ...(authStore ? { store: authStore } : {}),
  keyGenerator: sessionKeyGenerator,
});
