import { Router, type Request, type Response } from "express";
import { prisma } from "@youtube-short/shared";
import { Redis } from "ioredis";
import { config } from "../config/index.js";

const router = Router();

async function checkHealth(): Promise<{ dbOk: boolean; redisOk: boolean }> {
  let dbOk = false;
  let redisOk = false;

  try {
    await prisma.user.count();
    dbOk = true;
  } catch {
    dbOk = false;
  }

  let redis: Redis | null = null;
  try {
    redis = new Redis(config.REDIS_URL, { connectTimeout: 1500, maxRetriesPerRequest: 1 });
    const pingRes = await redis.ping();
    redisOk = pingRes === "PONG";
  } catch {
    redisOk = false;
  } finally {
    if (redis) {
      redis.disconnect();
    }
  }

  return { dbOk, redisOk };
}

// GET /api/health/live - Liveness probe
router.get("/health/live", (_req: Request, res: Response): void => {
  res.status(200).json({ status: "alive", timestamp: new Date().toISOString() });
});

// GET /api/health/ready - Readiness probe (DB & Redis)
router.get("/health/ready", async (_req: Request, res: Response): Promise<void> => {
  const { dbOk, redisOk } = await checkHealth();
  const isHealthy = dbOk && redisOk;
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ready" : "unhealthy",
    timestamp: new Date().toISOString(),
    services: {
      database: dbOk ? "connected" : "unreachable",
      redis: redisOk ? "connected" : "unreachable",
    },
  });
});

// GET /api/health - General fallback
router.get("/health", async (_req: Request, res: Response): Promise<void> => {
  const { dbOk, redisOk } = await checkHealth();
  const isHealthy = dbOk && redisOk;
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    services: {
      database: dbOk ? "connected" : "unreachable",
      redis: redisOk ? "connected" : "unreachable",
    },
  });
});

export default router;
