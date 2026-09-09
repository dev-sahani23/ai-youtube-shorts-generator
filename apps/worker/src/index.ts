import { Worker, Job } from "bullmq";
import { QueueNames, prisma, ProcessingStatus } from "@youtube-short/shared";
import { redisConnection } from "./queues";
import { config } from "./config";
import { logger } from "./lib/logger";

// Import processors
import { processDownloadJob } from "./processors/downloadProcessor";
import { processAudioExtractJob } from "./processors/audioExtractProcessor";
import { processTranscribeJob } from "./processors/transcribeProcessor";
import { processAnalyzeJob } from "./processors/analyzeProcessor";
import { processSubtitleJob } from "./processors/subtitleProcessor";
import { processRenderJob } from "./processors/renderProcessor";
import { processUploadJob } from "./processors/uploadProcessor";

async function main() {
  logger.info("Initializing BullMQ Worker processes...");

  // 1. Download Worker
  const downloadWorker = new Worker(QueueNames.DOWNLOAD, processDownloadJob, {
    connection: redisConnection,
    concurrency: 2,
  });

  // 2. Audio Extraction Worker
  const extractAudioWorker = new Worker(QueueNames.EXTRACT_AUDIO, processAudioExtractJob, {
    connection: redisConnection,
    concurrency: config.FFMPEG_CONCURRENCY,
  });

  // 3. Transcribe Worker (Whisper)
  const transcribeWorker = new Worker(QueueNames.TRANSCRIBE, processTranscribeJob, {
    connection: redisConnection,
    concurrency: config.GROQ_CONCURRENCY,
  });

  // 4. Analyze Worker (Candidate generation and scoring)
  const analyzeWorker = new Worker(QueueNames.ANALYZE, processAnalyzeJob, {
    connection: redisConnection,
    concurrency: config.GROQ_CONCURRENCY,
  });

  // 5. Subtitle Worker
  const subtitleWorker = new Worker(QueueNames.GENERATE_SUBTITLES, processSubtitleJob, {
    connection: redisConnection,
    concurrency: 4,
  });

  // 6. Render Worker (FFmpeg)
  const renderWorker = new Worker(QueueNames.RENDER, processRenderJob, {
    connection: redisConnection,
    concurrency: config.FFMPEG_CONCURRENCY,
  });

  // 7. Upload Worker
  const uploadWorker = new Worker(QueueNames.UPLOAD, processUploadJob, {
    connection: redisConnection,
    concurrency: 2,
  });

  // 8. Test Worker for pipeline verification
  const testWorker = new Worker(
    QueueNames.TEST_JOB,
    async (job: Job) => {
      logger.info({ data: job.data }, "Processing test job successfully");
      if (job.data.processingJobId) {
        await prisma.processingJob.update({
          where: { id: job.data.processingJobId },
          data: { status: ProcessingStatus.READY_FOR_REVIEW, progress: 100 },
        });
      }
      return { success: true };
    },
    { connection: redisConnection }
  );

  const workers = [
    downloadWorker,
    extractAudioWorker,
    transcribeWorker,
    analyzeWorker,
    subtitleWorker,
    renderWorker,
    uploadWorker,
    testWorker,
  ];

  for (const w of workers) {
    w.on("failed", async (job, err) => {
      logger.error({ queue: w.name, jobId: job?.id, err: err.message }, "Job failed");
      const sourceVideoId = (job?.data as any)?.sourceVideoId;
      if (sourceVideoId) {
        try {
          await prisma.sourceVideo.update({
            where: { id: sourceVideoId },
            data: { status: ProcessingStatus.FAILED },
          });
          await prisma.processingJob.updateMany({
            where: { sourceVideoId },
            data: {
              status: ProcessingStatus.FAILED,
              error: err.message,
              errorCode: "JOB_PROCESSING_FAILURE",
              retryCount: { increment: 1 },
            },
          });
        } catch (dbErr: any) {
          logger.error({ dbErr: dbErr.message }, "Failed to update failure status in DB");
        }
      }
    });

    w.on("completed", (job) => {
      logger.info({ queue: w.name, jobId: job.id }, "Job completed successfully");
    });
  }

  logger.info("All BullMQ workers active and listening to queues.");

  // Graceful shutdown
  const shutdown = async () => {
    logger.info("Gracefully stopping all BullMQ workers...");
    await Promise.all(workers.map((w) => w.close()));
    redisConnection.disconnect();
    logger.info("All workers stopped.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  logger.error({ err }, "Worker bootstrap failed");
  process.exit(1);
});
