import { Job } from "bullmq";
import { prisma, type SubtitleJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { subtitleService } from "../services/subtitleService.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processSubtitleJob(job: Job<SubtitleJobPayload>): Promise<void> {
  const { generatedShortId } = job.data;
  logger.info({ generatedShortId }, "Generating subtitles for short");

  const short = await prisma.generatedShort.findUnique({
    where: { id: generatedShortId },
    include: {
      subtitleTrack: true,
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
    message: "Generating animated karaoke subtitles...",
    timestamp: new Date().toISOString(),
  });

  const allSegments = short.sourceVideo.transcript.segments;
  // Slice segments covering the clip range
  const clipSegments = allSegments
    .filter((s) => s.endTime >= short.startTime && s.startTime <= short.endTime)
    .map((s) => {
      const seg: {
        startTime: number;
        endTime: number;
        text: string;
        words?: Array<{ word: string; start: number; end: number }>;
      } = {
        startTime: s.startTime,
        endTime: s.endTime,
        text: s.text,
        ...(s.words ? { words: s.words as Array<{ word: string; start: number; end: number }> } : {}),
      };
      return seg;
    });

  const rawStyle = short.subtitleTrack?.styleConfig as Record<string, unknown> | null;
  const styleConfig = {
    fontFamily: (rawStyle?.["fontFamily"] as string) ?? "Montserrat-Bold",
    fontSize: (rawStyle?.["fontSize"] as number) ?? 38,
    primaryColor: (rawStyle?.["primaryColor"] as string) ?? "&H00FFFFFF",
    highlightColor: (rawStyle?.["highlightColor"] as string) ?? "&H0000FFFF",
    outlineColor: (rawStyle?.["outlineColor"] as string) ?? "&H00000000",
    outlineWidth: (rawStyle?.["outlineWidth"] as number) ?? 3,
    backColor: (rawStyle?.["backColor"] as string) ?? "&H80000000",
    position: (rawStyle?.["position"] as "bottom" | "top" | "center") ?? "bottom",
    alignment: (rawStyle?.["alignment"] as number) ?? 2,
    marginV: (rawStyle?.["marginV"] as number) ?? 220,
    marginH: (rawStyle?.["marginH"] as number) ?? 60,
    maxLines: (rawStyle?.["maxLines"] as number) ?? 2,
    maxCharsPerLine: (rawStyle?.["maxCharsPerLine"] as number) ?? 24,
    karaokeEffect: (rawStyle?.["karaokeEffect"] as boolean) ?? true,
  };

  const srtContent = subtitleService.generateSrt(clipSegments, short.startTime);
  const assContent = subtitleService.generateAss(clipSegments, short.startTime, styleConfig);

  const srtRelativeKey = `shorts/${generatedShortId}/subtitles.srt`;
  const assRelativeKey = `shorts/${generatedShortId}/subtitles.ass`;

  await storage.putObject(srtRelativeKey, srtContent);
  await storage.putObject(assRelativeKey, assContent);

  await prisma.subtitleTrack.upsert({
    where: { generatedShortId },
    create: {
      generatedShortId,
      styleConfig,
      srtPath: srtRelativeKey,
      assPath: assRelativeKey,
    },
    update: {
      srtPath: srtRelativeKey,
      assPath: assRelativeKey,
    },
  });

  logger.info({ generatedShortId }, "Subtitles generated, queueing video render");

  await queues.render.add("render", {
    sourceVideoId: short.sourceVideoId,
    generatedShortId,
    forceRerender: false,
  });
}
