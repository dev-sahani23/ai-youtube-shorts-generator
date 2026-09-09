import { Job } from "bullmq";
import { prisma, DownloadJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { ytDlpService } from "../services/ytDlpService";
import { logger } from "../lib/logger";
import { queues } from "../queues";

export async function processDownloadJob(job: Job<DownloadJobPayload>): Promise<void> {
  const { sourceVideoId, youtubeUrl } = job.data;
  logger.info({ sourceVideoId, youtubeUrl }, "Starting download stage");

  const video = await prisma.sourceVideo.findUnique({
    where: { id: sourceVideoId },
  });

  if (!video) {
    throw new Error(`SourceVideo ${sourceVideoId} not found`);
  }

  // Idempotency: Skip if already downloaded and storage path exists
  if (video.storagePath && video.status !== ProcessingStatus.QUEUED && video.status !== ProcessingStatus.FAILED) {
    logger.info({ sourceVideoId }, "Source video already acquired, advancing to extract audio");
    await queues.extractAudio.add("extract-audio", {
      sourceVideoId,
      videoPath: video.storagePath,
    });
    return;
  }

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
      duration: metadata.duration,
      width: metadata.width,
      height: metadata.height,
      title: video.title || metadata.title,
    },
  });

  logger.info({ sourceVideoId, relativePath }, "Download complete, queueing audio extraction");

  // Advance pipeline
  await queues.extractAudio.add("extract-audio", {
    sourceVideoId,
    videoPath: relativePath,
  });
}
