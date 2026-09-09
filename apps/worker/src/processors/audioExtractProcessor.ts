import { Job } from "bullmq";
import { prisma, AudioExtractJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { ffmpegService } from "../services/ffmpegService";
import { storage } from "../lib/storage";
import { logger } from "../lib/logger";
import { queues } from "../queues";

export async function processAudioExtractJob(job: Job<AudioExtractJobPayload>): Promise<void> {
  const { sourceVideoId, videoPath } = job.data;
  logger.info({ sourceVideoId, videoPath }, "Starting audio extraction stage");

  const video = await prisma.sourceVideo.findUnique({
    where: { id: sourceVideoId },
  });

  if (!video) throw new Error(`SourceVideo ${sourceVideoId} not found`);

  // Idempotency: Skip if audio already extracted
  if (video.audioStoragePath && (await storage.exists(video.audioStoragePath))) {
    logger.info({ sourceVideoId }, "Audio file already exists, skipping to transcription");
    await queues.transcribe.add("transcribe", {
      sourceVideoId,
      audioPath: video.audioStoragePath,
    });
    return;
  }

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.EXTRACTING_AUDIO },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.EXTRACTING_AUDIO, currentStage: "EXTRACTING_AUDIO", progress: 25 },
  });

  const absoluteVideoPath = storage.getAbsolutePath(videoPath);
  const { relativePath } = await ffmpegService.extractAudio(absoluteVideoPath, sourceVideoId);

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { audioStoragePath: relativePath },
  });

  logger.info({ sourceVideoId, audioPath: relativePath }, "Audio extracted, queueing transcription");

  await queues.transcribe.add("transcribe", {
    sourceVideoId,
    audioPath: relativePath,
  });
}
