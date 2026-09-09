import { Router, Request, Response, NextFunction } from "express";
import {
  prisma,
  SubmitSourceVideoRequestSchema,
  ProcessingStatus,
} from "@youtube-short/shared";
import { validate } from "../middleware/validate";
import { authMiddleware } from "../middleware/auth";
import { assertSourceVideoOwnership } from "../middleware/ownership";
import { heavyActionLimiter } from "../middleware/rateLimit";
import { queues } from "../jobs/queue";
import { NotFoundError } from "../lib/errors";

const router = Router();

// POST /api/source-videos - Submit video URL for processing
router.post(
  "/",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: SubmitSourceVideoRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { youtubeUrl, ownershipConfirmed } = req.body;
      const userId = req.user!.id;

      // Extract YouTube Video ID
      let youtubeVideoId = "";
      const match = youtubeUrl.match(/(?:youtu\.be\/|v=)([\w-]{11})/);
      if (match && match[1]) {
        youtubeVideoId = match[1];
      } else {
        youtubeVideoId = "unknown";
      }

      // Create SourceVideo and initial ProcessingJob
      const sourceVideo = await prisma.sourceVideo.create({
        data: {
          userId,
          youtubeUrl,
          youtubeVideoId,
          ownershipConfirmed,
          status: ProcessingStatus.QUEUED,
          processingJobs: {
            create: {
              status: ProcessingStatus.QUEUED,
              currentStage: "QUEUED",
              progress: 0,
            },
          },
        },
        include: {
          processingJobs: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });

      const processingJob = sourceVideo.processingJobs[0];

      // Enqueue download job in BullMQ
      await queues.download.add("download", {
        sourceVideoId: sourceVideo.id,
        youtubeUrl,
        processingJobId: processingJob?.id,
      });

      return res.status(201).json({
        message: "Source video submitted and processing job queued",
        sourceVideo,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/source-videos/:id - Fetch SourceVideo details
router.get("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id, req.user!.id);
    return res.status(200).json({ sourceVideo: video });
  } catch (error) {
    next(error);
  }
});

// GET /api/source-videos/:id/jobs/:jobId - Get job status and progress
router.get("/:id/jobs/:jobId", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertSourceVideoOwnership(req.params.id, req.user!.id);
    const job = await prisma.processingJob.findUnique({
      where: { id: req.params.jobId },
    });

    if (!job || job.sourceVideoId !== req.params.id) {
      throw new NotFoundError("Processing job not found for this video");
    }

    return res.status(200).json({ job });
  } catch (error) {
    next(error);
  }
});

// GET /api/source-videos/:id/transcript - Get full transcript with segments
router.get("/:id/transcript", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertSourceVideoOwnership(req.params.id, req.user!.id);
    const transcript = await prisma.transcript.findUnique({
      where: { sourceVideoId: req.params.id },
      include: {
        segments: {
          orderBy: { orderIndex: "asc" },
        },
      },
    });

    if (!transcript) {
      throw new NotFoundError("Transcript not available yet for this video");
    }

    return res.status(200).json({ transcript });
  } catch (error) {
    next(error);
  }
});

// GET /api/source-videos/:id/shorts - List all generated Shorts for a source video
router.get("/:id/shorts", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await assertSourceVideoOwnership(req.params.id, req.user!.id);
    const shorts = await prisma.generatedShort.findMany({
      where: { sourceVideoId: req.params.id },
      include: {
        subtitleTrack: true,
        clipCandidate: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({ shorts });
  } catch (error) {
    next(error);
  }
});

export default router;
