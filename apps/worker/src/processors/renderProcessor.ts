import path from "path";
import type { Job } from "bullmq";
import {
  prisma,
  type Prisma,
  type RenderJobPayload,
  ProcessingStatus,
  ShortStatus,
  SubtitleStyleSchema,
  type SubtitleChunk,
} from "@youtube-short/shared";
import { ffmpegService } from "../services/ffmpegService.js";
import { subtitleService } from "../services/subtitleService.js";
import { remapTimeline } from "../services/timelineRemapper.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processRenderJob(job: Job<RenderJobPayload>): Promise<void> {
  const { sourceVideoId, generatedShortId, forceRerender } = job.data;
  logger.info({ sourceVideoId, generatedShortId }, "Starting render stage for short");

  const short = await prisma.generatedShort.findUnique({
    where: { id: generatedShortId },
    include: {
      subtitleTrack: true,
      sourceVideo: true,
      clipCandidate: true,
    },
  });

  if (!short || !short.sourceVideo.storagePath) {
    throw new Error(`Short ${generatedShortId} or source video storage path missing`);
  }

  // Idempotency check: Skip if already rendered and not forcing rerender
  if (short.storagePath && !short.renderIsStale && !short.needsRerender && !forceRerender) {
    logger.info({ generatedShortId }, "Short already rendered, marking ready for review");
    await prisma.generatedShort.update({
      where: { id: generatedShortId },
      data: { status: ShortStatus.READY },
      select: { id: true },
    });
    return;
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.RENDERING,
    progress: 80,
    message: "Rendering 9:16 vertical video with transitions & polish...",
    timestamp: new Date().toISOString(),
  });

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.sourceVideo.update({
      where: { id: sourceVideoId },
      data: { status: ProcessingStatus.RENDERING },
      select: { id: true },
    });
    await tx.generatedShort.update({
      where: { id: generatedShortId },
      data: { status: ShortStatus.RENDERING },
      select: { id: true },
    });
    await tx.processingJob.updateMany({
      where: { sourceVideoId },
      data: { status: ProcessingStatus.RENDERING, currentStage: "RENDERING", progress: 85 },
    });
  });

  const absoluteSourceVideoPath = storage.getAbsolutePath(short.sourceVideo.storagePath);
  const durationSec = short.endTime - short.startTime;
  const fontsDir = path.resolve(process.cwd(), "assets/fonts");

  // Silence trimming & Subtitle re-timing if trimSilence is enabled
  let assSubtitlePath = short.subtitleTrack?.assPath
    ? storage.getAbsolutePath(short.subtitleTrack.assPath)
    : undefined;

  if (short.trimSilence && short.subtitleTrack?.chunks) {
    logger.info({ generatedShortId }, "Silence trimming enabled, detecting silent pauses");
    const speechSegments = await ffmpegService.detectSilenceSegments({
      videoPath: absoluteSourceVideoPath,
      startTime: short.startTime,
      duration: durationSec,
    });

    if (speechSegments.length > 1) {
      const originalChunks = short.subtitleTrack.chunks as unknown as SubtitleChunk[];
      const remappedChunks = remapTimeline(originalChunks, speechSegments);

      const parsedStyle = SubtitleStyleSchema.parse(
        (short.subtitleTrack.styleConfig as Record<string, unknown>) ?? {}
      );
      const remappedAssContent = subtitleService.generateAssFromChunks(
        remappedChunks,
        parsedStyle,
        short.hookOverlayText ?? short.clipCandidate?.hookText ?? undefined
      );

      const remappedAssKey = `shorts/${generatedShortId}/subtitles_trimmed.ass`;
      await storage.putObject(remappedAssKey, remappedAssContent);
      assSubtitlePath = storage.getAbsolutePath(remappedAssKey);
    }
  }

  const { relativePath: renderedPath, durationMs: actualDurationMs } =
    await ffmpegService.renderVerticalClip({
      sourceVideoPath: absoluteSourceVideoPath,
      generatedShortId,
      startTime: short.startTime,
      duration: durationSec,
      transition: short.transition,
      cropMode: "center",
      ...(assSubtitlePath ? { assSubtitlePath } : {}),
      fontsDir,
    });

  // Generate thumbnail from first second of the rendered short
  const { relativePath: thumbPath } = await ffmpegService.generateThumbnail({
    videoPath: storage.getAbsolutePath(renderedPath),
    generatedShortId,
    timestamp: 0.5,
  });

  // DB update with actual durationMs and reset stale flags
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.generatedShort.update({
      where: { id: generatedShortId },
      data: {
        storagePath: renderedPath,
        thumbnailPath: thumbPath,
        durationMs: actualDurationMs,
        status: ShortStatus.READY,
        renderIsStale: false,
        needsRerender: false,
      },
      select: { id: true },
    });

    await tx.sourceVideo.update({
      where: { id: sourceVideoId },
      data: { status: ProcessingStatus.READY_FOR_REVIEW },
      select: { id: true },
    });

    await tx.processingJob.updateMany({
      where: { sourceVideoId },
      data: {
        status: ProcessingStatus.READY_FOR_REVIEW,
        currentStage: "READY_FOR_REVIEW",
        progress: 100,
      },
    });
  });

  await publishPipelineEvent(sourceVideoId, {
    type: "done",
    message: `Short render completed (${(actualDurationMs / 1000).toFixed(1)}s). Ready for review.`,
    timestamp: new Date().toISOString(),
  });

  logger.info(
    { generatedShortId, renderedPath, actualDurationMs },
    "Short render finished and validated. Ready for review."
  );
}
