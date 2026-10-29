import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma, ProcessingStatus, ShortStatus, UploadStatus, type DashboardStatsDTO } from "@youtube-short/shared";
import { authMiddleware } from "../middleware/auth.js";

const router = Router();

// GET /api/dashboard/stats
router.get("/stats", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;

    const [
      totalVideos,
      queuedVideos,
      completedVideos,
      failedVideos,
      totalShorts,
      publishedShorts,
      approvedShorts,
      connectedChannels,
    ] = await Promise.all([
      prisma.sourceVideo.count({ where: { userId, deletedAt: null } }),
      prisma.sourceVideo.count({
        where: {
          userId,
          deletedAt: null,
          status: { in: [ProcessingStatus.QUEUED, ProcessingStatus.DOWNLOADING, ProcessingStatus.ANALYZING, ProcessingStatus.RENDERING] },
        },
      }),
      prisma.sourceVideo.count({ where: { userId, deletedAt: null, status: ProcessingStatus.READY_FOR_REVIEW } }),
      prisma.sourceVideo.count({ where: { userId, deletedAt: null, status: ProcessingStatus.FAILED } }),
      prisma.generatedShort.count({ where: { sourceVideo: { userId, deletedAt: null }, deletedAt: null } }),
      prisma.generatedShort.count({ where: { sourceVideo: { userId, deletedAt: null }, deletedAt: null, status: ShortStatus.PUBLISHED } }),
      prisma.generatedShort.count({ where: { sourceVideo: { userId, deletedAt: null }, deletedAt: null, status: ShortStatus.APPROVED } }),
      prisma.youTubeAccount.count({ where: { userId, isConnected: true } }),
    ]);

    // Daily YouTube Data API v3 upload quota estimate (10,000 units / day, upload takes 1600 units = max 6 uploads/day)
    const uploadedToday = await prisma.uploadJob.count({
      where: {
        youtubeAccount: { userId },
        status: UploadStatus.PUBLISHED,
        createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    });

    const quotaUsedUnits = uploadedToday * 1600;
    const quotaEstimatePercent = Math.min(100, Math.round((quotaUsedUnits / 10000) * 100));

    const stats: DashboardStatsDTO = {
      totalVideos,
      queuedVideos,
      completedVideos,
      failedVideos,
      totalShorts,
      publishedShorts,
      approvedShorts,
      connectedChannels,
      quotaEstimatePercent,
    };

    res.status(200).json({ stats });
  } catch (error: unknown) {
    next(error);
  }
});

export default router;

