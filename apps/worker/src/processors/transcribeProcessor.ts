import { Job } from "bullmq";
import { prisma, type TranscribeJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { groqService } from "../services/groqService.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processTranscribeJob(job: Job<TranscribeJobPayload>): Promise<void> {
  const { sourceVideoId, audioPath } = job.data;
  logger.info({ sourceVideoId, audioPath }, "Starting transcription stage");

  // Idempotency: Skip if real transcript already exists
  const existingTranscript = await prisma.transcript.findUnique({
    where: { sourceVideoId },
    include: { segments: true },
  });

  const isMockTranscript =
    existingTranscript?.segments.length === 2 &&
    existingTranscript?.segments[0]?.text.includes("Never gonna give you up") &&
    existingTranscript?.rawResponse &&
    Boolean((existingTranscript.rawResponse as Record<string, unknown>)["fullText"]?.toString().includes("Never gonna give you up"));

  if (existingTranscript && existingTranscript.segments.length > 0 && !isMockTranscript) {
    logger.info({ sourceVideoId }, "Transcript already exists, advancing to analyze");
    await queues.analyze.add("analyze", {
      sourceVideoId,
      transcriptId: existingTranscript.id,
    });
    return;
  }

  if (existingTranscript && isMockTranscript) {
    await prisma.transcriptSegment.deleteMany({ where: { transcriptId: existingTranscript.id } });
    await prisma.transcript.delete({ where: { id: existingTranscript.id } });
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.TRANSCRIBING,
    progress: 40,
    message: "Transcribing audio with Whisper...",
    timestamp: new Date().toISOString(),
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.TRANSCRIBING },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.TRANSCRIBING, currentStage: "TRANSCRIBING", progress: 40 },
  });

  const absoluteAudioPath = storage.getAbsolutePath(audioPath);
  const result = await groqService.transcribeAudio(absoluteAudioPath);

  const transcript = await prisma.transcript.create({
    data: {
      sourceVideoId,
      language: result.language,
      rawResponse: { fullText: result.text },
      segments: {
        create: result.segments.map((s: { orderIndex: number; startTime: number; endTime: number; text: string; words?: unknown }) => ({
          orderIndex: s.orderIndex,
          startTime: s.startTime,
          endTime: s.endTime,
          text: s.text,
          words: s.words ? JSON.parse(JSON.stringify(s.words)) : undefined,
        })),
      },
    },
  });

  logger.info({ sourceVideoId, segmentsCount: result.segments.length }, "Transcription complete, queueing analyze");

  await queues.analyze.add("analyze", {
    sourceVideoId,
    transcriptId: transcript.id,
  });
}
