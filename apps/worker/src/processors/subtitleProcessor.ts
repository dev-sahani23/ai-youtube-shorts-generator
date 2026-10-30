import { Job } from "bullmq";
import {
  prisma,
  type SubtitleJobPayload,
  ProcessingStatus,
  SubtitleStyleSchema,
  type SubtitleStyle,
  type SubtitleChunk,
} from "@youtube-short/shared";
import { subtitleService } from "../services/subtitleService.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processSubtitleJob(job: Job<SubtitleJobPayload>): Promise<void> {
  const { generatedShortId } = job.data;
  logger.info({ generatedShortId }, "Generating phrase-aware animated subtitles for short");

  const short = await prisma.generatedShort.findUnique({
    where: { id: generatedShortId },
    include: {
      subtitleTrack: true,
      clipCandidate: true,
      sourceVideo: {
        include: {
          transcript: {
            include: { segments: { orderBy: { orderIndex: "asc" } } },
          },
        },
      },
    },
  });

  if (!short || !short.sourceVideo.transcript) {
    throw new Error(`Short ${generatedShortId} or its transcript not found`);
  }

  await publishPipelineEvent(short.sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.GENERATING_SUBTITLES,
    progress: 80,
    message: "Generating premium animated karaoke subtitles...",
    timestamp: new Date().toISOString(),
  });

  const allSegments = short.sourceVideo.transcript.segments;
  const clipStartSec = short.startTime;
  const clipEndSec = short.endTime;
  const clipStartMs = Math.round(clipStartSec * 1000);
  const clipDurationMs = Math.max(1000, Math.round((clipEndSec - clipStartSec) * 1000));

  // Slice transcript segments intersecting with this short
  const clipSegments = allSegments
    .filter((s: (typeof allSegments)[number]) => s.endTime >= clipStartSec && s.startTime <= clipEndSec)
    .map((s: (typeof allSegments)[number]) => ({
      startTime: s.startTime,
      endTime: s.endTime,
      text: s.text,
      ...(s.words ? { words: s.words as Array<{ word: string; start: number; end: number }> } : {}),
    }));

  // Resolve style and animation
  const rawStyle = short.subtitleTrack?.styleConfig as Record<string, unknown> | null;
  const parsedStyle: SubtitleStyle = SubtitleStyleSchema.parse({
    fontFamily: rawStyle?.["fontFamily"] ?? "Montserrat-Bold",
    fontSizePx: rawStyle?.["fontSizePx"] ?? rawStyle?.["fontSize"] ?? 38,
    primaryColor: rawStyle?.["primaryColor"] ?? "&H00FFFFFF",
    highlightColor: rawStyle?.["highlightColor"] ?? "&H0000E5FF",
    outlineColor: rawStyle?.["outlineColor"] ?? "&H00000000",
    outlineWidth: rawStyle?.["outlineWidth"] ?? 4,
    shadow: rawStyle?.["shadow"] ?? 2,
    alignment: rawStyle?.["alignment"] ?? 2,
    marginV: rawStyle?.["marginV"] ?? 480,
    uppercase: rawStyle?.["uppercase"] ?? true,
    animation: short.subtitleTrack?.animation ?? rawStyle?.["animation"] ?? "KARAOKE_SWEEP",
    animationInMs: rawStyle?.["animationInMs"] ?? 150,
    animationOutMs: rawStyle?.["animationOutMs"] ?? 150,
    maxWordsPerChunk: rawStyle?.["maxWordsPerChunk"] ?? 4,
    maxCharsPerLine: rawStyle?.["maxCharsPerLine"] ?? 18,
    preset: short.subtitleTrack?.preset ?? rawStyle?.["preset"] ?? "karaoke-neon",
  });

  // Extract emphasis words
  const emphasisWords: string[] = Array.isArray(short.subtitleTrack?.emphasisWords)
    ? (short.subtitleTrack.emphasisWords as string[])
    : [];

  // Generate phrase-aware chunks
  const chunks: SubtitleChunk[] = subtitleService.buildChunksFromSegments(
    clipSegments,
    clipStartMs,
    clipDurationMs,
    {
      maxWordsPerChunk: parsedStyle.maxWordsPerChunk,
      maxCharsPerLine: parsedStyle.maxCharsPerLine,
      uppercase: parsedStyle.uppercase,
      emphasisWords,
    }
  );

  const hookOverlayText = short.hookOverlayText ?? short.clipCandidate?.hookText ?? undefined;

  // Generate .ass and .srt from the same chunks
  const assContent = subtitleService.generateAssFromChunks(chunks, parsedStyle, hookOverlayText);
  const srtContent = subtitleService.generateSrtFromChunks(chunks);

  const srtRelativeKey = `shorts/${generatedShortId}/subtitles.srt`;
  const assRelativeKey = `shorts/${generatedShortId}/subtitles.ass`;

  await storage.putObject(srtRelativeKey, srtContent);
  await storage.putObject(assRelativeKey, assContent);

  // Persist chunks and update SubtitleTrack in DB
  await prisma.subtitleTrack.upsert({
    where: { generatedShortId },
    create: {
      generatedShortId,
      preset: parsedStyle.preset,
      animation: parsedStyle.animation,
      chunkCount: chunks.length,
      chunks: chunks as unknown as any,
      emphasisWords,
      styleConfig: parsedStyle,
      srtPath: srtRelativeKey,
      assPath: assRelativeKey,
    },
    update: {
      preset: parsedStyle.preset,
      animation: parsedStyle.animation,
      chunkCount: chunks.length,
      chunks: chunks as unknown as any,
      styleConfig: parsedStyle,
      srtPath: srtRelativeKey,
      assPath: assRelativeKey,
    },
  });

  logger.info(
    { generatedShortId, chunkCount: chunks.length, animation: parsedStyle.animation },
    "Subtitles generated successfully, queueing video render"
  );

  await queues.render.add("render", {
    sourceVideoId: short.sourceVideoId,
    generatedShortId,
    forceRerender: false,
  });
}
