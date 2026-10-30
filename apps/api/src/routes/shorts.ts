import { Router, type Request, type Response, type NextFunction } from "express";
import {
  prisma,
  UpdateShortRequestSchema,
  RenderShortRequestSchema,
  ApproveShortRequestSchema,
  UploadShortRequestSchema,
  SuggestBoundsRequestSchema,
  SubtitleStyleSchema,
  ShortStatus,
  UploadStatus,
  ProcessingStatus,
  BoundaryType,
  ShortTransition,
  clipConfig,
  NotFoundError,
  ValidationError,
  ConflictError,
  isLegalProcessingTransition,
  chunkWordsIntoPhrases,
  generateAssFile,
  generateSrtFromChunks,
} from "@youtube-short/shared";
import { storage } from "../lib/storage.js";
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

// GET /api/shorts/:id/subtitles - Return subtitle track and chunks for live preview
router.get("/:id/subtitles", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const short = await assertShortOwnership(req.params.id as string, req.user!.id);
    const track = await prisma.subtitleTrack.findUnique({
      where: { generatedShortId: short.id },
    });

    if (!track) {
      throw new NotFoundError("Subtitle track not found for this short");
    }

    res.status(200).json({
      preset: track.preset,
      animation: track.animation,
      style: track.styleConfig,
      chunkCount: track.chunkCount,
      chunks: track.chunks ?? [],
      emphasisWords: track.emphasisWords ?? [],
    });
  } catch (error: unknown) {
    next(error);
  }
});

// PUT /api/shorts/:id/subtitles - Update subtitle style and regenerate ASS/SRT without re-transcription
router.put(
  "/:id/subtitles",
  authMiddleware,
  validate({ body: SubtitleStyleSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const style = req.body as ReturnType<typeof SubtitleStyleSchema.parse>;

      // Load transcript segments
      const sourceVideo = await prisma.sourceVideo.findUnique({
        where: { id: short.sourceVideoId },
        include: {
          transcript: {
            include: { segments: { orderBy: { orderIndex: "asc" } } },
          },
        },
      });

      if (!sourceVideo?.transcript) {
        throw new NotFoundError("Transcript segments not found for this short's source video");
      }

      const clipStartSec = short.startTime;
      const clipEndSec = short.endTime;
      const clipStartMs = Math.round(clipStartSec * 1000);
      const clipDurationMs = Math.max(1000, Math.round((clipEndSec - clipStartSec) * 1000));

      const intersectingSegments = sourceVideo.transcript.segments.filter(
        (s: { startTime: number; endTime: number; text: string; words?: unknown }) =>
          s.endTime >= clipStartSec && s.startTime <= clipEndSec
      );

      // Flatten words
      const rawWords: Array<{ text: string; startMs: number; endMs: number }> = [];
      for (const seg of intersectingSegments) {
        if (Array.isArray(seg.words) && seg.words.length > 0) {
          for (const w of seg.words as Array<{ word?: string; text?: string; start: number; end: number }>) {
            const wordText = (w.word ?? w.text ?? "").trim();
            if (wordText) {
              rawWords.push({
                text: wordText,
                startMs: Math.round(w.start * 1000),
                endMs: Math.round(w.end * 1000),
              });
            }
          }
        } else {
          const split = seg.text.trim().split(/\s+/).filter(Boolean);
          const dur = Math.round((seg.endTime - seg.startTime) * 1000);
          const perWord = Math.floor(dur / Math.max(1, split.length));
          split.forEach((w: string, idx: number) => {
            const s = Math.round(seg.startTime * 1000) + idx * perWord;
            rawWords.push({ text: w, startMs: s, endMs: s + perWord });
          });
        }
      }

      // Existing emphasis words
      const existingTrack = await prisma.subtitleTrack.findUnique({
        where: { generatedShortId: short.id },
      });
      const emphasisWords: string[] = Array.isArray(existingTrack?.emphasisWords)
        ? (existingTrack.emphasisWords as string[])
        : [];

      // Chunk with updated style preferences
      const chunks = chunkWordsIntoPhrases(rawWords, clipStartMs, clipDurationMs, {
        maxWordsPerChunk: style.maxWordsPerChunk,
        maxCharsPerLine: style.maxCharsPerLine,
        uppercase: style.uppercase,
        emphasisWords,
      });

      // Regenerate .ass and .srt files
      const hookOverlayText = short.hookOverlayText ?? undefined;
      const assContent = generateAssFile(chunks, style, hookOverlayText);
      const srtContent = generateSrtFromChunks(chunks);

      const srtRelativeKey = `shorts/${short.id}/subtitles.srt`;
      const assRelativeKey = `shorts/${short.id}/subtitles.ass`;

      await storage.putObject(srtRelativeKey, srtContent);
      await storage.putObject(assRelativeKey, assContent);

      const updatedTrack = await prisma.subtitleTrack.upsert({
        where: { generatedShortId: short.id },
        create: {
          generatedShortId: short.id,
          preset: style.preset,
          animation: style.animation,
          chunkCount: chunks.length,
          chunks: chunks as unknown as any,
          emphasisWords,
          styleConfig: style as unknown as any,
          srtPath: srtRelativeKey,
          assPath: assRelativeKey,
        },
        update: {
          preset: style.preset,
          animation: style.animation,
          chunkCount: chunks.length,
          chunks: chunks as unknown as any,
          styleConfig: style as unknown as any,
          srtPath: srtRelativeKey,
          assPath: assRelativeKey,
        },
      });

      await prisma.generatedShort.update({
        where: { id: short.id },
        data: { needsRerender: true, renderIsStale: true },
        select: { id: true },
      });

      res.status(200).json({
        message: "Subtitles updated successfully",
        subtitleTrack: updatedTrack,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/shorts/:id/suggest-bounds - Re-run boundary snapping around user-dragged range
router.post(
  "/:id/suggest-bounds",
  authMiddleware,
  validate({ body: SuggestBoundsRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const { startMs: reqStartMs, endMs: reqEndMs } = req.body as { startMs: number; endMs: number };

      if (reqEndMs <= reqStartMs) {
        throw new ValidationError("endMs must be greater than startMs");
      }

      // Fetch transcript segments
      const sourceVideo = await prisma.sourceVideo.findUnique({
        where: { id: short.sourceVideoId },
        include: {
          transcript: {
            include: { segments: { orderBy: { orderIndex: "asc" } } },
          },
        },
      });

      if (!sourceVideo?.transcript?.segments || sourceVideo.transcript.segments.length === 0) {
        throw new NotFoundError("Transcript segments not found");
      }

      const segments = sourceVideo.transcript.segments;
      const totalDurMs = Math.round((sourceVideo.duration ?? segments[segments.length - 1]!.endTime) * 1000);

      // Find nearest segment start to reqStartMs
      let bestStartMs = reqStartMs;
      let startBoundary: BoundaryType = BoundaryType.SENTENCE;
      let minStartDiff = Infinity;

      for (const seg of segments) {
        const segStartMs = Math.round(seg.startTime * 1000);
        const diff = Math.abs(segStartMs - reqStartMs);
        if (diff < minStartDiff && diff <= clipConfig.SNAP_TOLERANCE_MS * 2) {
          minStartDiff = diff;
          bestStartMs = segStartMs;
        }
      }

      // Find nearest segment end to reqEndMs
      let bestEndMs = reqEndMs;
      let endBoundary: BoundaryType = BoundaryType.SENTENCE;
      let minEndDiff = Infinity;

      for (const seg of segments) {
        const segEndMs = Math.round(seg.endTime * 1000);
        const diff = Math.abs(segEndMs - reqEndMs);
        if (diff < minEndDiff && diff <= clipConfig.SNAP_TOLERANCE_MS * 2) {
          minEndDiff = diff;
          bestEndMs = segEndMs;
        }
      }

      // Apply lead-in & tail-out
      const snappedStartMs = Math.max(0, bestStartMs - clipConfig.LEAD_IN_MS);
      const snappedEndMs = Math.min(totalDurMs, bestEndMs + clipConfig.TAIL_OUT_MS);

      // Ensure duration guardrails
      let finalEndMs = snappedEndMs;
      if (finalEndMs - snappedStartMs < clipConfig.MIN_SHORT_MS) {
        finalEndMs = Math.min(totalDurMs, snappedStartMs + clipConfig.MIN_SHORT_MS);
      } else if (finalEndMs - snappedStartMs > clipConfig.MAX_SHORT_MS) {
        finalEndMs = snappedStartMs + clipConfig.MAX_SHORT_MS;
      }

      res.status(200).json({
        startMs: snappedStartMs,
        endMs: finalEndMs,
        startBoundary,
        endBoundary,
        reason: `Snapped to complete sentence boundaries with natural ${(clipConfig.LEAD_IN_MS / 1000).toFixed(2)}s lead-in and ${(clipConfig.TAIL_OUT_MS / 1000).toFixed(2)}s tail-out`,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// PATCH /api/shorts/:id - Edit trim range with server-side guardrail re-validation, metadata, transitions
router.patch(
  "/:id",
  authMiddleware,
  validate({ body: UpdateShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const body = req.body as {
        title?: string;
        description?: string;
        hashtags?: string[];
        startTime?: number;
        endTime?: number;
        startMs?: number;
        endMs?: number;
        transition?: ShortTransition;
        trimSilence?: boolean;
        hookOverlayText?: string | null;
        subtitleStyle?: Record<string, unknown>;
        style?: Record<string, unknown>;
      };

      // Server-side re-validation of trim range against guardrails
      const currentStartMs = Math.round(short.startTime * 1000);
      const currentEndMs = Math.round(short.endTime * 1000);

      const effectiveStartMs = body.startMs ?? (body.startTime !== undefined ? Math.round(body.startTime * 1000) : currentStartMs);
      const effectiveEndMs = body.endMs ?? (body.endTime !== undefined ? Math.round(body.endTime * 1000) : currentEndMs);

      const trimChanged = effectiveStartMs !== currentStartMs || effectiveEndMs !== currentEndMs;

      if (trimChanged) {
        if (effectiveEndMs <= effectiveStartMs) {
          throw new ValidationError(`Invalid range: endMs (${effectiveEndMs}) must be greater than startMs (${effectiveStartMs})`);
        }
        const durMs = effectiveEndMs - effectiveStartMs;
        if (durMs < clipConfig.MIN_SHORT_MS) {
          throw new ValidationError(
            `Clip duration is too short (${(durMs / 1000).toFixed(1)}s). Minimum Short duration is ${clipConfig.MIN_SHORT_MS / 1000}s to contain a complete moment.`
          );
        }
        if (durMs > clipConfig.MAX_SHORT_MS) {
          throw new ValidationError(
            `Clip duration is too long (${(durMs / 1000).toFixed(1)}s). Maximum Short duration is ${clipConfig.MAX_SHORT_MS / 1000}s.`
          );
        }
      }

      const transitionChanged = body.transition !== undefined && body.transition !== short.transition;
      const trimSilenceChanged = body.trimSilence !== undefined && body.trimSilence !== short.trimSilence;
      const hookOverlayChanged = body.hookOverlayText !== undefined && body.hookOverlayText !== short.hookOverlayText;
      const subtitleChanged = body.subtitleStyle !== undefined || body.style !== undefined;

      const needsRerender = trimChanged || transitionChanged || trimSilenceChanged || hookOverlayChanged || subtitleChanged ? true : short.needsRerender;
      const renderIsStale = needsRerender ? true : short.renderIsStale;

      const effectiveStartTime = effectiveStartMs / 1000;
      const effectiveEndTime = effectiveEndMs / 1000;
      const effectiveDurationMs = effectiveEndMs - effectiveStartMs;

      const updatedShort = await prisma.generatedShort.update({
        where: { id: short.id },
        data: {
          title: body.title ?? short.title,
          description: body.description ?? short.description,
          hashtags: body.hashtags ?? short.hashtags,
          startTime: effectiveStartTime,
          endTime: effectiveEndTime,
          durationMs: effectiveDurationMs,
          transition: body.transition ?? short.transition,
          trimSilence: body.trimSilence !== undefined ? body.trimSilence : short.trimSilence,
          hookOverlayText: body.hookOverlayText !== undefined ? body.hookOverlayText : short.hookOverlayText,
          needsRerender,
          renderIsStale,
        },
        include: { subtitleTrack: true, clipCandidate: true },
      });

      const styleToApply = body.subtitleStyle || body.style;
      if (styleToApply && updatedShort.subtitleTrack) {
        const currentStyle = (updatedShort.subtitleTrack.styleConfig as Record<string, unknown>) ?? {};
        await prisma.subtitleTrack.update({
          where: { id: updatedShort.subtitleTrack.id },
          data: {
            styleConfig: {
              ...currentStyle,
              ...styleToApply,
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

// POST /api/shorts/:id/render - Enqueue (re)render with optimistic concurrency & state validation
router.post(
  "/:id/render",
  authMiddleware,
  heavyActionLimiter,
  validate({ body: RenderShortRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const short = await assertShortOwnership(req.params.id as string, req.user!.id);
      const { forceRerender, plan } = req.body as { forceRerender?: boolean; plan?: unknown };

      // State Machine check
      const currentStatus = short.sourceVideo?.status;
      if (currentStatus && !isLegalProcessingTransition(currentStatus, ProcessingStatus.RENDERING)) {
        if (!forceRerender && currentStatus === ProcessingStatus.RENDERING) {
          throw new ConflictError("Video is currently rendering");
        }
      }

      // Optimistic concurrency version increment
      const updated = await prisma.generatedShort.update({
        where: { id: short.id, version: short.version },
        data: {
          version: { increment: 1 },
          status: ShortStatus.RENDERING,
          renderIsStale: false,
          needsRerender: false,
          ...(plan && (plan as { transition?: ShortTransition }).transition
            ? { transition: (plan as { transition: ShortTransition }).transition }
            : {}),
          ...(plan && (plan as { trimSilence?: boolean }).trimSilence !== undefined
            ? { trimSilence: (plan as { trimSilence: boolean }).trimSilence }
            : {}),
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
