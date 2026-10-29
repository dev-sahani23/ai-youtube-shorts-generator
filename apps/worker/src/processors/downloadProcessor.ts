import fs from "fs";
import type { Job } from "bullmq";
import { prisma, type DownloadJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { ytDlpService } from "../services/ytDlpService.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processDownloadJob(job: Job<DownloadJobPayload>): Promise<void> {
  const { sourceVideoId, youtubeUrl } = job.data;
  logger.info({ sourceVideoId, youtubeUrl }, "Starting download stage");

  const video = await prisma.sourceVideo.findUnique({
    where: { id: sourceVideoId },
  });

  if (!video) {
    throw new Error(`SourceVideo ${sourceVideoId} not found`);
  }

  // Idempotency: Skip if already downloaded and storage path exists with real content (> 1KB)
  let fileIsValid = false;
  if (video.storagePath && (await storage.exists(video.storagePath))) {
    try {
      const stats = fs.statSync(storage.getAbsolutePath(video.storagePath));
      fileIsValid = stats.size > 1000;
    } catch {
      fileIsValid = false;
    }
  }

  if (fileIsValid && video.status !== ProcessingStatus.QUEUED && video.status !== ProcessingStatus.FAILED) {
    logger.info({ sourceVideoId }, "Source video already acquired, advancing to extract audio");
    await queues.extractAudio.add("extract-audio", {
      sourceVideoId,
      videoPath: video.storagePath!,
    });
    return;
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.DOWNLOADING,
    progress: 10,
    timestamp: new Date().toISOString(),
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.DOWNLOADING },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.DOWNLOADING, currentStage: "DOWNLOADING", progress: 10 },
  });

  const { relativePath, metadata } = await ytDlpService.downloadVideo(youtubeUrl, sourceVideoId);

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: {
      storagePath: relativePath,
      duration: metadata.duration ?? null,
      width: metadata.width ?? null,
      height: metadata.height ?? null,
      title: video.title ?? metadata.title ?? null,
    },
  });

  // Advance to next stage in the pipeline
  await queues.extractAudio.add("extract-audio", {
    sourceVideoId,
    videoPath: relativePath,
  });

  logger.info({ sourceVideoId, relativePath }, "Download stage complete. Queued extract-audio");
}
