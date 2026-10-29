import type { Job } from "bullmq";
import {
  prisma,
  type RenderJobPayload,
  ProcessingStatus,
  ShortStatus,
} from "@youtube-short/shared";
import { ffmpegService } from "../services/ffmpegService.js";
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
    },
  });

  if (!short || !short.sourceVideo.storagePath) {
    throw new Error(`Short ${generatedShortId} or source video storage path missing`);
  }

  // Idempotency check: Skip if already rendered and not forcing rerender
  if (short.storagePath && !short.renderIsStale && !forceRerender) {
    logger.info({ generatedShortId }, "Short already rendered, marking ready for review");
    await prisma.generatedShort.update({
      where: { id: generatedShortId },
      data: { status: ShortStatus.READY },
    });
    return;
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.RENDERING,
    progress: 80,
    timestamp: new Date().toISOString(),
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.RENDERING },
  });

  await prisma.generatedShort.update({
    where: { id: generatedShortId },
    data: { status: ShortStatus.RENDERING },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.RENDERING, currentStage: "RENDERING", progress: 85 },
  });

  const absoluteSourceVideoPath = storage.getAbsolutePath(short.sourceVideo.storagePath);
  const duration = short.endTime - short.startTime;
  const assSubtitlePath = short.subtitleTrack?.assPath
    ? storage.getAbsolutePath(short.subtitleTrack.assPath)
    : undefined;

  const { relativePath: renderedPath } = await ffmpegService.renderVerticalClip({
    sourceVideoPath: absoluteSourceVideoPath,
    generatedShortId,
    startTime: short.startTime,
    duration,
    ...(assSubtitlePath ? { assSubtitlePath } : {}),
  });

  // Generate thumbnail from first second of the rendered short
  const { relativePath: thumbPath } = await ffmpegService.generateThumbnail({
    videoPath: storage.getAbsolutePath(renderedPath),
    generatedShortId,
    timestamp: 0.5,
  });

  await prisma.generatedShort.update({
    where: { id: generatedShortId },
    data: {
      storagePath: renderedPath,
      thumbnailPath: thumbPath,
      status: ShortStatus.READY,
      renderIsStale: false,
    },
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.READY_FOR_REVIEW },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: {
      status: ProcessingStatus.READY_FOR_REVIEW,
      currentStage: "READY_FOR_REVIEW",
      progress: 100,
    },
  });

  await publishPipelineEvent(sourceVideoId, {
    type: "done",
    message: "Short render finished. Ready for review.",
    timestamp: new Date().toISOString(),
  });

  logger.info({ generatedShortId, renderedPath, thumbPath }, "Short render finished. Ready for review.");
}
