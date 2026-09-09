import { Router, Request, Response } from "express";
import { prisma } from "@youtube-short/shared";
import { Redis } from "ioredis";
import { config } from "../config";

const router = Router();

router.get("/health", async (_req: Request, res: Response) => {
  let dbOk = false;
  let redisOk = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch (err) {
    dbOk = false;
  }

  let redis: Redis | null = null;
  try {
    redis = new Redis(config.REDIS_URL, { connectTimeout: 1500, maxRetriesPerRequest: 1 });
    const pingRes = await redis.ping();
    redisOk = pingRes === "PONG";
  } catch (err) {
    redisOk = false;
  } finally {
    if (redis) {
      redis.disconnect();
    }
  }

  const isHealthy = dbOk && redisOk;
  return res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    services: {
      database: dbOk ? "connected" : "unreachable",
      redis: redisOk ? "connected" : "unreachable",
    },
  });
});

export default router;
