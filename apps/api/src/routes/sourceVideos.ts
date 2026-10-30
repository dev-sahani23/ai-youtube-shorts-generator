import { Router, type Request, type Response, type NextFunction } from "express";
import { Redis } from "ioredis";
import {
  prisma,
  SubmitSourceVideoRequestSchema,
  SourceVideoListQuerySchema,
  ProcessingStatus,
  type SourceVideoDTO,
  type PipelineSseEvent,
  NotFoundError,
  ConflictError,
  ValidationError,
} from "@youtube-short/shared";
import { validate } from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { assertSourceVideoOwnership } from "../middleware/ownership.js";
import { heavyActionLimiter } from "../middleware/rateLimit.js";
import { queues } from "../jobs/queue.js";
import { config } from "../config/index.js";

const router = Router();

// GET /api/source-videos - List user videos with cursor pagination & search
router.get(
  "/",
  authMiddleware,
  validate({ query: SourceVideoListQuerySchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { cursor, limit, status, q } = req.query as unknown as {
        cursor?: string;
        limit: number;
        status?: ProcessingStatus;
        q?: string;
      };
      const userId = req.user!.id;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const whereClause: any = {
        userId,
        deletedAt: null,
      };

      if (status) {
        whereClause.status = status;
      }

      if (q) {
        whereClause.OR = [
          { title: { contains: q, mode: "insensitive" } },
          { youtubeVideoId: { contains: q, mode: "insensitive" } },
        ];
      }

      const [total, itemsWithOneExtra] = await Promise.all([
        prisma.sourceVideo.count({ where: whereClause }),
        prisma.sourceVideo.findMany({
          where: whereClause,
          take: limit + 1,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          include: {
            processingJobs: {
              orderBy: { createdAt: "desc" },
              take: 1,
            },
            _count: {
              select: { generatedShorts: true },
            },
          },
        }),
      ]);

      const hasMore = itemsWithOneExtra.length > limit;
      const items = hasMore ? itemsWithOneExtra.slice(0, limit) : itemsWithOneExtra;
      const nextCursor = hasMore && items.length > 0 ? (items[items.length - 1]?.id ?? null) : null;

      const mapped: SourceVideoDTO[] = items.map((v: (typeof itemsWithOneExtra)[number]) => ({
        id: v.id,
        userId: v.userId,
        youtubeUrl: v.youtubeUrl,
        youtubeVideoId: v.youtubeVideoId,
        title: v.title,
        duration: v.duration,
        width: v.width,
        height: v.height,
        ownershipConfirmed: v.ownershipConfirmed,
        status: v.status,
        processingJobs: v.processingJobs as SourceVideoDTO["processingJobs"],
        shortsCount: v._count.generatedShorts,
        createdAt: v.createdAt,
        updatedAt: v.updatedAt,
      }));

      res.status(200).json({
        items: mapped,
        nextCursor,
        total,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/source-videos - Submit video URL
router.post(
  "/",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: SubmitSourceVideoRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { youtubeUrl, ownershipConfirmed } = req.body as {
        youtubeUrl: string;
        ownershipConfirmed: boolean;
      };
      const userId = req.user!.id;

      // Extract YouTube Video ID
      const match = youtubeUrl.match(/(?:youtu\.be\/|v=|shorts\/|live\/)([\w-]{11})/);
      const youtubeVideoId = match?.[1] ?? "unknown";

      if (youtubeVideoId === "unknown") {
        throw new ValidationError("Could not extract a valid 11-character YouTube video ID");
      }

      // Check if user already submitted this video (including soft-deleted or previously failed)
      const existing = await prisma.sourceVideo.findFirst({
        where: { youtubeVideoId, userId },
        include: {
          processingJobs: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });

      if (existing) {
        // Case 1: Video was soft-deleted, restore and re-queue it
        if (existing.deletedAt !== null) {
          const restored = await prisma.sourceVideo.update({
            where: { id: existing.id },
            data: {
              deletedAt: null,
              status: ProcessingStatus.QUEUED,
              ownershipConfirmed,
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

          const processingJob = restored.processingJobs[0];
          await queues.download.add(
            "download",
            {
              sourceVideoId: restored.id,
              youtubeUrl,
              processingJobId: processingJob?.id,
            },
            { attempts: 3, backoff: { type: "exponential", delay: 2000 } }
          );

          res.status(200).json({
            message: "Restored deleted video and re-queued processing",
            id: restored.id,
            sourceVideo: restored,
          });
          return;
        }

        // Case 2: Video was previously FAILED - automatically re-queue it
        if (existing.status === ProcessingStatus.FAILED) {
          const updated = await prisma.sourceVideo.update({
            where: { id: existing.id },
            data: {
              status: ProcessingStatus.QUEUED,
              ownershipConfirmed,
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

          const processingJob = updated.processingJobs[0];
          await queues.download.add(
            "download",
            {
              sourceVideoId: updated.id,
              youtubeUrl,
              processingJobId: processingJob?.id,
            },
            { attempts: 3, backoff: { type: "exponential", delay: 2000 } }
          );

          res.status(200).json({
            message: "Re-started processing for previously failed video",
            id: updated.id,
            sourceVideo: updated,
          });
          return;
        }

        // Case 3: Video is already active or completed - return existing video so user is redirected to tracker
        res.status(200).json({
          message: "Video is already registered in your library",
          id: existing.id,
          sourceVideo: existing,
        });
        return;
      }

      // Create SourceVideo and initial ProcessingJob atomically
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
      await queues.download.add(
        "download",
        {
          sourceVideoId: sourceVideo.id,
          youtubeUrl,
          processingJobId: processingJob?.id,
        },
        { attempts: 3, backoff: { type: "exponential", delay: 2000 } }
      );

      res.status(201).json({
        message: "Source video submitted and processing job queued",
        id: sourceVideo.id,
        sourceVideo: {
          id: sourceVideo.id,
          userId: sourceVideo.userId,
          youtubeUrl: sourceVideo.youtubeUrl,
          youtubeVideoId: sourceVideo.youtubeVideoId,
          title: sourceVideo.title,
          duration: sourceVideo.duration,
          width: sourceVideo.width,
          height: sourceVideo.height,
          ownershipConfirmed: sourceVideo.ownershipConfirmed,
          status: sourceVideo.status,
          processingJobs: sourceVideo.processingJobs as SourceVideoDTO["processingJobs"],
          createdAt: sourceVideo.createdAt,
          updatedAt: sourceVideo.updatedAt,
        },
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// GET /api/source-videos/:id - Fetch SourceVideo details
router.get("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);
    const fullVideo = await prisma.sourceVideo.findUnique({
      where: { id: video.id },
      include: {
        processingJobs: {
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: { generatedShorts: true, clipCandidates: true },
        },
      },
    });

    if (!fullVideo) {
      throw new NotFoundError("Source video not found");
    }

    res.status(200).json({ sourceVideo: fullVideo, ...fullVideo });
  } catch (error: unknown) {
    next(error);
  }
});

// DELETE /api/source-videos/:id - Soft-delete video and cancel in-flight jobs
router.delete("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);

    // Soft delete video and its shorts
    const now = new Date();
    await prisma.$transaction([
      prisma.sourceVideo.update({
        where: { id: video.id },
        data: { deletedAt: now },
      }),
      prisma.generatedShort.updateMany({
        where: { sourceVideoId: video.id },
        data: { deletedAt: now },
      }),
    ]);

    res.status(200).json({ message: "Source video deleted successfully" });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/source-videos/:id/jobs - Get latest processing job for video
router.get("/:id/jobs", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);
    const job = await prisma.processingJob.findFirst({
      where: { sourceVideoId: video.id },
      orderBy: { createdAt: "desc" },
    });

    if (!job) {
      throw new NotFoundError("Processing job not found for this video");
    }

    res.status(200).json({ job, ...job });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/source-videos/:id/jobs/:jobId - Get job status
router.get("/:id/jobs/:jobId", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await assertSourceVideoOwnership(req.params.id as string, req.user!.id);
    const job = await prisma.processingJob.findUnique({
      where: { id: req.params.jobId as string },
    });

    if (!job || job.sourceVideoId !== req.params.id) {
      throw new NotFoundError("Processing job not found for this video");
    }

    res.status(200).json({ job });
  } catch (error: unknown) {
    next(error);
  }
});

// POST /api/source-videos/:id/jobs/:jobId/retry - Retry failed job
router.post("/:id/jobs/:jobId/retry", authMiddleware, heavyActionLimiter, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);
    const job = await prisma.processingJob.findUnique({
      where: { id: req.params.jobId as string },
    });

    if (!job || job.sourceVideoId !== req.params.id) {
      throw new NotFoundError("Processing job not found");
    }

    const updatedJob = await prisma.processingJob.update({
      where: { id: job.id },
      data: {
        status: ProcessingStatus.QUEUED,
        currentStage: "QUEUED",
        progress: 0,
        error: null,
        errorCode: null,
        retryCount: { increment: 1 },
      },
    });

    await prisma.sourceVideo.update({
      where: { id: video.id },
      data: { status: ProcessingStatus.QUEUED },
    });

    // Re-queue at the download entry point
    await queues.download.add("download", {
      sourceVideoId: video.id,
      youtubeUrl: video.youtubeUrl,
      processingJobId: updatedJob.id,
    });

    res.status(200).json({
      message: "Job restarted and queued successfully",
      job: updatedJob,
    });
  } catch (error: unknown) {
    next(error);
  }
});

// POST /api/source-videos/:id/jobs/:jobId/cancel - Cancel active job
router.post("/:id/jobs/:jobId/cancel", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);

    await prisma.processingJob.updateMany({
      where: { sourceVideoId: video.id },
      data: {
        status: ProcessingStatus.FAILED,
        error: "Processing was cancelled by the user",
        errorCode: "USER_CANCELLED",
      },
    });

    await prisma.sourceVideo.update({
      where: { id: video.id },
      data: { status: ProcessingStatus.FAILED },
    });

    res.status(200).json({ message: "Job cancelled successfully" });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/source-videos/:id/transcript - Get transcript with segments
router.get("/:id/transcript", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const videoId = req.params.id as string;
    await assertSourceVideoOwnership(videoId, req.user!.id);
    const transcript = await prisma.transcript.findUnique({
      where: { sourceVideoId: videoId },
      include: {
        segments: {
          orderBy: { orderIndex: "asc" },
        },
      },
    });

    if (!transcript) {
      throw new NotFoundError("Transcript not available yet for this video");
    }

    res.status(200).json({ transcript });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/source-videos/:id/shorts - List all generated shorts
router.get("/:id/shorts", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const videoId = req.params.id as string;
    await assertSourceVideoOwnership(videoId, req.user!.id);
    const shorts = await prisma.generatedShort.findMany({
      where: { sourceVideoId: videoId, deletedAt: null },
      include: {
        subtitleTrack: true,
        clipCandidate: true,
        uploadJobs: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ shorts });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/source-videos/:id/candidates - List all candidates with 9 scores
router.get("/:id/candidates", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const videoId = req.params.id as string;
    await assertSourceVideoOwnership(videoId, req.user!.id);
    const candidates = await prisma.clipCandidate.findMany({
      where: { sourceVideoId: videoId },
      orderBy: { overallScore: "desc" },
    });

    res.status(200).json({ candidates });
  } catch (error: unknown) {
    next(error);
  }
});

// POST /api/source-videos/:id/candidates/:candidateId/promote - Promote candidate to short
router.post(
  "/:id/candidates/:candidateId/promote",
  authMiddleware,
  heavyActionLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const videoId = req.params.id as string;
      const candidateId = req.params.candidateId as string;
      const video = await assertSourceVideoOwnership(videoId, req.user!.id);
      const candidate = await prisma.clipCandidate.findFirst({
        where: { id: candidateId, sourceVideoId: video.id },
      });

      if (!candidate) {
        throw new NotFoundError("Clip candidate not found");
      }

      // Check if short already exists for candidate
      const existingShort = await prisma.generatedShort.findUnique({
        where: { clipCandidateId: candidate.id },
      });

      if (existingShort) {
        res.status(200).json({
          message: "Short already generated from this candidate",
          short: existingShort,
          ...existingShort,
        });
        return;
      }

      // Create new generated short with default subtitle track
      const short = await prisma.generatedShort.create({
        data: {
          sourceVideoId: video.id,
          clipCandidateId: candidate.id,
          title: `Viral Insight: ${candidate.transcriptText.slice(0, 50)}... #Shorts`,
          description: `${candidate.transcriptText.slice(0, 150)}...\n\n#Shorts #viral`,
          hashtags: ["#Shorts", "#viral"],
          startTime: candidate.startTime,
          endTime: candidate.endTime,
          status: "DRAFT",
          subtitleTrack: {
            create: {
              styleConfig: {
                fontFamily: "Montserrat-Bold",
                fontSize: 38,
                position: "bottom",
                karaokeEffect: true,
              },
            },
          },
        },
        include: {
          subtitleTrack: true,
          clipCandidate: true,
        },
      });

      // Mark candidate selected
      await prisma.clipCandidate.update({
        where: { id: candidate.id },
        data: { selected: true },
      });

      // Queue subtitles and render
      await queues.generateSubtitles.add("generate-subtitles", {
        generatedShortId: short.id,
      });

      res.status(201).json({
        message: "Candidate promoted to Short and rendering queued",
        short,
        ...short,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// GET /api/source-videos/:id/events - Realtime SSE for Pipeline Progress
router.get("/:id/events", authMiddleware, async (req: Request, res: Response): Promise<void> => {
  const sourceVideoId = req.params.id as string;
  try {
    await assertSourceVideoOwnership(sourceVideoId, req.user!.id);
  } catch {
    res.status(404).end();
    return;
  }

  // Set SSE Headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Send initial connected comment
  res.write(`: connected at ${new Date().toISOString()}\n\n`);

  // Subscribe to Redis pub/sub channel for this video
  const subRedis = new Redis(config.REDIS_URL);
  const channel = `job:${sourceVideoId}`;

  await subRedis.subscribe(channel);

  subRedis.on("message", (_ch, message) => {
    try {
      const event = JSON.parse(message) as PipelineSseEvent;
      res.write(`event: ${event.type}\n`);
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      // Ignore malformed Redis payload
    }
  });

  // Heartbeat keep-alive every 15 seconds
  const heartbeatTimer = setInterval(() => {
    res.write(`: heartbeat ${Date.now()}\n\n`);
  }, 15000);

  req.on("close", () => {
    clearInterval(heartbeatTimer);
    subRedis.unsubscribe(channel).catch(() => {});
    subRedis.disconnect();
  });
});

export default router;
