import { Job } from "bullmq";
import { prisma, SubtitleJobPayload, ProcessingStatus } from "@youtube-short/shared";
import { subtitleService } from "../services/subtitleService";
import { storage } from "../lib/storage";
import { logger } from "../lib/logger";
import { queues } from "../queues";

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

  const allSegments = short.sourceVideo.transcript.segments;
  // Slice segments covering the clip range
  const clipSegments = allSegments
    .filter((s) => s.endTime >= short.startTime && s.startTime <= short.endTime)
    .map((s) => ({
      startTime: s.startTime,
      endTime: s.endTime,
      text: s.text,
      words: s.words as any,
    }));

  const styleConfig = (short.subtitleTrack?.styleConfig as any) || {
    fontFamily: "Montserrat-Bold",
    fontSize: 38,
    primaryColor: "&H00FFFFFF",
    highlightColor: "&H0000FFFF",
    outlineColor: "&H00000000",
    outlineWidth: 3,
    backColor: "&H80000000",
    position: "bottom",
    alignment: 2,
    marginV: 220,
    marginH: 60,
    maxLines: 2,
    maxCharsPerLine: 24,
    karaokeEffect: true,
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
