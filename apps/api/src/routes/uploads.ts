import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "@youtube-short/shared";
import { authMiddleware } from "../middleware/auth";
import { NotFoundError, ForbiddenError } from "../lib/errors";

const router = Router();

// GET /api/uploads/:id - Upload and publishing status
router.get("/:id", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const uploadJob = await prisma.uploadJob.findUnique({
      where: { id: req.params.id },
      include: {
        generatedShort: {
          include: { sourceVideo: true },
        },
      },
    });

    if (!uploadJob) {
      throw new NotFoundError("Upload job not found");
    }

    if (uploadJob.generatedShort.sourceVideo.userId !== req.user!.id) {
      throw new ForbiddenError("You do not have access to this upload job");
    }

    return res.status(200).json({
      uploadJob: {
        id: uploadJob.id,
        status: uploadJob.status,
        youtubeVideoId: uploadJob.youtubeVideoId,
        youtubeUrl: uploadJob.youtubeUrl,
        error: uploadJob.error,
        retryCount: uploadJob.retryCount,
        createdAt: uploadJob.createdAt,
        updatedAt: uploadJob.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
