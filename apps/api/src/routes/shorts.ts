import { Router, Request, Response, NextFunction } from "express";
import {
  prisma,
  UpdateShortRequestSchema,
  RenderShortRequestSchema,
  ApproveShortRequestSchema,
  UploadShortRequestSchema,
  ShortStatus,
  UploadStatus,
} from "@youtube-short/shared";
import { validate } from "../middleware/validate";
import { authMiddleware } from "../middleware/auth";
import { assertShortOwnership, assertYouTubeAccountOwnership } from "../middleware/ownership";
import { heavyActionLimiter } from "../middleware/rateLimit";
import { queues } from "../jobs/queue";
import { ValidationError, ConflictError } from "../lib/errors";

const router = Router();

// GET /api/shorts/:id - Fetch full Short detail for the editor
router.get("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const short = await assertShortOwnership(req.params.id, req.user!.id);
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

    return res.status(200).json({ short: fullShort });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/shorts/:id - Edit trim range, metadata, subtitle config
router.patch(
  "/:id",
  authMiddleware,
  validate({ body: UpdateShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const short = await assertShortOwnership(req.params.id, req.user!.id);
      const { title, description, hashtags, startTime, endTime, subtitleStyle } = req.body;

      // Check if trim or subtitles changed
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
        include: { subtitleTrack: true },
      });

      if (subtitleStyle && updatedShort.subtitleTrack) {
        const currentStyle = (updatedShort.subtitleTrack.styleConfig as any) || {};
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

      return res.status(200).json({
        message: "Short updated successfully",
        short: updatedShort,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/render - Enqueue (re)render
router.post(
  "/:id/render",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: RenderShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const short = await assertShortOwnership(req.params.id, req.user!.id);
      const { forceRerender } = req.body;

      // Re-generate subtitles first if trim/styles changed
      await queues.generateSubtitles.add("generate-subtitles", {
        generatedShortId: short.id,
      });

      return res.status(202).json({
        message: "Render job successfully enqueued",
        shortId: short.id,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/approve - Mark approved
router.post(
  "/:id/approve",
  authMiddleware,
  validate({ body: ApproveShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const short = await assertShortOwnership(req.params.id, req.user!.id);

      if (short.status === ShortStatus.PUBLISHED) {
        throw new ConflictError("Cannot alter approval of an already published Short");
      }

      const updatedShort = await prisma.generatedShort.update({
        where: { id: short.id },
        data: { status: req.body.approved ? ShortStatus.APPROVED : ShortStatus.DRAFT },
      });

      return res.status(200).json({
        message: `Short marked as ${updatedShort.status}`,
        short: updatedShort,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/upload - Trigger YouTube upload
router.post(
  "/:id/upload",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: UploadShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const short = await assertShortOwnership(req.params.id, req.user!.id);

      if (short.status !== ShortStatus.APPROVED) {
        throw new ValidationError("Short must be approved before uploading to YouTube");
      }

      // Check user has a connected YouTube account
      let accountId = req.body.youTubeAccountId;
      if (!accountId) {
        const connectedAccount = await prisma.youTubeAccount.findFirst({
          where: { userId: req.user!.id, isConnected: true },
        });
        if (!connectedAccount) {
          throw new ValidationError(
            "No connected YouTube account found. Please connect your YouTube channel first."
          );
        }
        accountId = connectedAccount.id;
      } else {
        await assertYouTubeAccountOwnership(accountId, req.user!.id);
      }

      // Check if an upload is already in flight for this Short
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

      return res.status(202).json({
        message: "Short upload job enqueued successfully",
        uploadJob,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
