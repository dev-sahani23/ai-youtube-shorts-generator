import { Job } from "bullmq";
import {
  prisma,
  type UploadJobPayload,
  UploadStatus,
  ShortStatus,
} from "@youtube-short/shared";
import { youtubeUploadService, decryptToken } from "../services/youtubeUploadService.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processUploadJob(job: Job<UploadJobPayload>): Promise<void> {
  const { uploadJobId, generatedShortId } = job.data;
  logger.info({ uploadJobId, generatedShortId }, "Starting YouTube upload stage");

  const uploadJob = await prisma.uploadJob.findUnique({
    where: { id: uploadJobId },
    include: {
      generatedShort: {
        include: { subtitleTrack: true },
      },
      youtubeAccount: true,
    },
  });

  if (!uploadJob || !uploadJob.generatedShort.storagePath) {
    throw new Error(`Upload job ${uploadJobId} or rendered video not found`);
  }

  // Idempotency: skip if already published
  if (uploadJob.status === UploadStatus.PUBLISHED && uploadJob.youtubeVideoId) {
    logger.info({ uploadJobId }, "Upload already completed and published");
    return;
  }

  await prisma.uploadJob.update({
    where: { id: uploadJobId },
    data: { status: UploadStatus.UPLOADING },
  });

  const account = uploadJob.youtubeAccount;
  const decryptedAccessToken = decryptToken(account.encryptedAccessToken);
  const decryptedRefreshToken = account.encryptedRefreshToken
    ? decryptToken(account.encryptedRefreshToken)
    : undefined;

  const absoluteVideoPath = storage.getAbsolutePath(uploadJob.generatedShort.storagePath);
  const srtPath = uploadJob.generatedShort.subtitleTrack?.srtPath
    ? storage.getAbsolutePath(uploadJob.generatedShort.subtitleTrack.srtPath)
    : undefined;

  try {
    const uploadResult = await youtubeUploadService.uploadShort({
      videoFilePath: absoluteVideoPath,
      title: uploadJob.generatedShort.title,
      description: uploadJob.generatedShort.description,
      tags: uploadJob.generatedShort.hashtags,
      accessToken: decryptedAccessToken,
      ...(decryptedRefreshToken ? { refreshToken: decryptedRefreshToken } : {}),
      ...(srtPath ? { srtFilePath: srtPath } : {}),
    });

    await prisma.uploadJob.update({
      where: { id: uploadJobId },
      data: {
        status: UploadStatus.PUBLISHED,
        youtubeVideoId: uploadResult.videoId,
        youtubeUrl: uploadResult.youtubeUrl,
      },
    });

    await prisma.generatedShort.update({
      where: { id: generatedShortId },
      data: { status: ShortStatus.PUBLISHED },
    });

    await publishPipelineEvent(uploadJob.generatedShort.sourceVideoId, {
      type: "done",
      message: `YouTube Short published successfully: ${uploadResult.youtubeUrl}`,
      timestamp: new Date().toISOString(),
    });

    logger.info({ uploadJobId, youtubeUrl: uploadResult.youtubeUrl }, "YouTube upload published successfully");
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error({ uploadJobId, err: errorMessage }, "YouTube upload failed");
    await prisma.uploadJob.update({
      where: { id: uploadJobId },
      data: {
        status: UploadStatus.FAILED,
        error: errorMessage,
        retryCount: { increment: 1 },
      },
    });
    throw err;
  }
}
