import { Router, type Request, type Response, type NextFunction } from "express";
import {
  prisma,
  UpdateShortRequestSchema,
  RenderShortRequestSchema,
  ApproveShortRequestSchema,
  UploadShortRequestSchema,
  ShortStatus,
  UploadStatus,
  NotFoundError,
  ValidationError,
  ConflictError,
} from "@youtube-short/shared";
import { validate } from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { assertShortOwnership, assertYouTubeAccountOwnership } from "../middleware/ownership.js";
import { heavyActionLimiter } from "../middleware/rateLimit.js";
import { queues } from "../jobs/queue.js";

const router = Router();

// GET /api/shorts/:id - Fetch full Short detail for editor
router.get("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const short = await assertShortOwnership(req.params.id as string, req.user!.id);
    const fullShort = await prisma.generatedShort.findUnique({
      where: { id: short.id },
      include: {
        subtitleTrack: true,
        clipCandidate: true,
        uploadJobs: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!fullShort) {
      throw new NotFoundError("Short not found");
    }

    res.status(200).json({ short: fullShort, ...fullShort });
  } catch (error: unknown) {
    next(error);
  }
});

// PATCH /api/shorts/:id - Edit trim range, metadata, subtitle config
router.patch(
  "/:id",
  authMiddleware,
  validate({ body: UpdateShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const { title, description, hashtags, startTime, endTime, subtitleStyle } = req.body as {
        title?: string;
        description?: string;
        hashtags?: string[];
        startTime?: number;
        endTime?: number;
        subtitleStyle?: Record<string, unknown>;
      };

      const trimChanged =
        (startTime !== undefined && startTime !== short.startTime) ||
        (endTime !== undefined && endTime !== short.endTime);
      const subtitleChanged = subtitleStyle !== undefined;

      const renderIsStale = trimChanged || subtitleChanged ? true : short.renderIsStale;

      const updatedShort = await prisma.generatedShort.update({
        where: { id: short.id },
        data: {
          title: title ?? short.title,
          description: description ?? short.description,
          hashtags: hashtags ?? short.hashtags,
          startTime: startTime ?? short.startTime,
          endTime: endTime ?? short.endTime,
          renderIsStale,
        },
        include: { subtitleTrack: true, clipCandidate: true },
      });

      if (subtitleStyle && updatedShort.subtitleTrack) {
        const currentStyle = (updatedShort.subtitleTrack.styleConfig as Record<string, unknown>) ?? {};
        await prisma.subtitleTrack.update({
          where: { id: updatedShort.subtitleTrack.id },
          data: {
            styleConfig: {
              ...currentStyle,
              ...subtitleStyle,
            },
          },
        });
      }

      res.status(200).json({
        message: "Short updated successfully",
        short: updatedShort,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/render - Enqueue (re)render with optimistic concurrency
router.post(
  "/:id/render",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: RenderShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const { forceRerender } = req.body as { forceRerender?: boolean };

      // Optimistic concurrency version increment
      const updated = await prisma.generatedShort.update({
        where: { id: short.id, version: short.version },
        data: {
          version: { increment: 1 },
          status: ShortStatus.RENDERING,
          renderIsStale: false,
        },
      });

      // Enqueue subtitle and render pipeline
      await queues.generateSubtitles.add("generate-subtitles", {
        generatedShortId: updated.id,
      });

      res.status(202).json({
        message: "Render job successfully enqueued",
        shortId: updated.id,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/approve - Mark approved
router.post(
  "/:id/approve",
  authMiddleware,
  validate({ body: ApproveShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const { approved } = req.body as { approved: boolean };

      if (short.status === ShortStatus.PUBLISHED) {
        throw new ConflictError("Cannot alter approval of an already published Short");
      }

      const updatedShort = await prisma.generatedShort.update({
        where: { id: short.id },
        data: { status: approved ? ShortStatus.APPROVED : ShortStatus.DRAFT },
        include: { subtitleTrack: true },
      });

      res.status(200).json({
        message: `Short marked as ${updatedShort.status}`,
        short: updatedShort,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/upload - Trigger YouTube upload (idempotent)
router.post(
  "/:id/upload",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: UploadShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);

      if (short.status !== ShortStatus.APPROVED && short.status !== ShortStatus.READY) {
        throw new ValidationError("Short must be approved or ready before uploading to YouTube");
      }

      let accountId = (req.body as { youTubeAccountId?: string }).youTubeAccountId;
      if (!accountId) {
        const connectedAccount = await prisma.youTubeAccount.findFirst({
          where: { userId: req.user!.id, isConnected: true },
        });
        if (!connectedAccount) {
          throw new ValidationError("No connected YouTube account found. Please connect your YouTube channel first.");
        }
        accountId = connectedAccount.id;
      } else {
        await assertYouTubeAccountOwnership(accountId, req.user!.id);
      }

      // Check for in-flight active upload (idempotent)
      const existingActiveUpload = await prisma.uploadJob.findFirst({
        where: {
          generatedShortId: short.id,
          status: { in: [UploadStatus.PENDING, UploadStatus.UPLOADING] },
        },
      });

      if (existingActiveUpload) {
        throw new ConflictError("An upload for this Short is already in progress");
      }

      const uploadJob = await prisma.uploadJob.create({
        data: {
          generatedShortId: short.id,
          youtubeAccountId: accountId,
          status: UploadStatus.PENDING,
        },
      });

      await queues.upload.add("upload", {
        uploadJobId: uploadJob.id,
        generatedShortId: short.id,
        youTubeAccountId: accountId,
      });

      res.status(202).json({
        message: "Short upload job enqueued successfully",
        uploadJob,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// GET /api/shorts/:id/upload-status - Get upload status
router.get("/:id/upload-status", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const short = await assertShortOwnership(req.params.id as string, req.user!.id);
    const uploadJob = await prisma.uploadJob.findFirst({
      where: { generatedShortId: short.id },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ uploadJob: uploadJob ?? null });
  } catch (error: unknown) {
    next(error);
  }
});

export default router;
