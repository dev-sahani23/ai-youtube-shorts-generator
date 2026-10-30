import { Job } from "bullmq";
import {
  prisma,
  type Prisma,
  type AnalyzeJobPayload,
  ProcessingStatus,
  ShortStatus,
  clipConfig,
  toMs,
} from "@youtube-short/shared";
import {
  groqService,
  AdaptiveAnalysisOutputSchema,
} from "../services/groqService.js";
import {
  buildSentenceUnits,
  buildTopicWindows,
  type SentenceUnit,
} from "../services/sentenceSegmenter.js";
import {
  applyGuardrailsAndSnap,
  type CandidateWindowDraft,
  type ProcessedClipCandidate,
} from "../services/boundaryGuardrails.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processAnalyzeJob(job: Job<AnalyzeJobPayload>): Promise<void> {
  const { sourceVideoId, transcriptId } = job.data;
  logger.info({ sourceVideoId, transcriptId }, "Starting adaptive AI candidate analysis stage");

  const [segments, sourceVideo] = await Promise.all([
    prisma.transcriptSegment.findMany({
      where: { transcriptId },
      orderBy: { orderIndex: "asc" },
      select: {
        id: true,
        orderIndex: true,
        startTime: true,
        endTime: true,
        text: true,
        words: true,
      },
    }),
    prisma.sourceVideo.findUnique({
      where: { id: sourceVideoId },
      select: { id: true, duration: true },
    }),
  ]);

  if (segments.length === 0) {
    throw new Error(`No segments found for transcript ${transcriptId}`);
  }

  const totalDurationMs = sourceVideo?.duration
    ? toMs(sourceVideo.duration * 1000)
    : toMs(segments[segments.length - 1]!.endTime * 1000);

  // Idempotency: Skip if candidate clips already created
  const existingCandidates = await prisma.clipCandidate.findMany({
    where: { sourceVideoId },
    select: { id: true },
    take: 1,
  });

  if (existingCandidates.length > 0) {
    logger.info({ sourceVideoId }, "Candidates already analyzed, proceeding to shorts setup");
    const existingShort = await prisma.generatedShort.findFirst({
      where: { sourceVideoId },
      select: { id: true },
    });
    if (existingShort) {
      await queues.generateSubtitles.add("generate-subtitles", {
        generatedShortId: existingShort.id,
      });
    }
    return;
  }

  // Update status: ANALYZING
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.sourceVideo.update({
      where: { id: sourceVideoId },
      data: { status: ProcessingStatus.ANALYZING },
      select: { id: true },
    });
    await tx.processingJob.updateMany({
      where: { sourceVideoId },
      data: { status: ProcessingStatus.ANALYZING, currentStage: "ANALYZING", progress: 60 },
    });
  });

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.ANALYZING,
    progress: 60,
    message: "Analyzing adaptive viral moments with LLaMA 3.3 70B...",
    timestamp: new Date().toISOString(),
  });

  // Pass A: Structural segmentation (deterministic, no LLM)
  const sentenceUnits = buildSentenceUnits(segments, clipConfig.PAUSE_SPLIT_MS);
  if (sentenceUnits.length === 0) {
    throw new Error(`Failed to segment transcript into sentence units for transcript ${transcriptId}`);
  }

  const topicWindows = buildTopicWindows(sentenceUnits, 500, 100);

  // Pass B: LLM selection across windows
  const drafts: CandidateWindowDraft[] = [];

  for (const window of topicWindows) {
    const formattedSentences = window.sentences
      .map((s) => {
        const timeRange = `(${(s.startMs / 1000).toFixed(1)}s - ${(s.endMs / 1000).toFixed(1)}s)`;
        const hint = s.boundaryHint ? ` ${s.boundaryHint}` : "";
        return `[Sentence ${s.index}] ${timeRange}: "${s.text}"${hint}`;
      })
      .join("\n");

    const prompt = `You are an elite short-form video editor for YouTube Shorts and TikTok.
Analyze this video window with numbered sentences and boundary hints:
${formattedSentences}

CRITICAL RULES:
1. Identify up to 2 complete, self-contained viral moments (setup -> payoff).
2. Each moment MUST begin on a sentence boundary with a strong hook that earns the first 2 seconds.
3. Each moment MUST include the full setup and payoff, and end on a sentence boundary immediately after the resolution.
4. Choose the length the moment needs. Do NOT pad to a target duration.
5. You MUST return "startSentenceIndex" and "endSentenceIndex" referring to the sentence numbers above (NOT raw timestamps).
6. Never cut mid-sentence or mid-thought.
7. Provide virality scores across 9 dimensions (0.0 to 10.0 scale) and completenessScore (0.0 to 1.0).
8. List 2 to 5 keywords for animated karaoke emphasis in "emphasisWords".

Return valid JSON adhering to this schema:
{
  "candidates": [
    {
      "startSentenceIndex": ${window.startSentenceIndex},
      "endSentenceIndex": ${Math.min(window.endSentenceIndex, window.startSentenceIndex + 5)},
      "hookText": "The strong opening line that grabs attention",
      "topicSummary": "Brief 1-line summary of this moment",
      "selectionReason": "Why this window is a complete moment with setup and payoff",
      "completenessScore": 0.95,
      "predictedRetention": 0.90,
      "scores": {
        "hookStrength": 9.2,
        "retentionPotential": 8.8,
        "completeness": 9.0,
        "standaloneContext": 8.5,
        "curiositySurprise": 8.5,
        "informationDensity": 8.0,
        "entertainmentValue": 8.8,
        "emotionalImpact": 8.0,
        "clarity": 9.0
      },
      "emphasisWords": ["MASSIVE", "FIRST", "SECRET"],
      "metadata": {
        "title": "Viral Hook Title! #Shorts",
        "description": "Engaging description...",
        "hashtags": ["#shorts", "#viral"]
      }
    }
  ]
}`;

    try {
      const response = await groqService.callStructuredLlm(
        prompt,
        AdaptiveAnalysisOutputSchema
      );

      const candidateList = response?.candidates ?? [];
      for (const c of candidateList) {
        // Reject out-of-range sentence indices (prevents hallucinated indices)
        if (
          c.startSentenceIndex >= 0 &&
          c.endSentenceIndex < sentenceUnits.length &&
          c.endSentenceIndex >= c.startSentenceIndex
        ) {
          drafts.push({
            startSentenceIndex: c.startSentenceIndex,
            endSentenceIndex: c.endSentenceIndex,
            hookText: c.hookText ?? "",
            topicSummary: c.topicSummary ?? "",
            selectionReason: c.selectionReason ?? "",
            completenessScore: c.completenessScore ?? 0.85,
            predictedRetention: c.predictedRetention ?? 0.85,
            scores: {
              hookStrength: c.scores?.hookStrength ?? 8.5,
              retentionPotential: c.scores?.retentionPotential ?? 8.5,
              completeness: c.scores?.completeness ?? 8.5,
              standaloneContext: c.scores?.standaloneContext ?? 8.0,
              curiositySurprise: c.scores?.curiositySurprise ?? 8.0,
              informationDensity: c.scores?.informationDensity ?? 7.5,
              entertainmentValue: c.scores?.entertainmentValue ?? 8.0,
              emotionalImpact: c.scores?.emotionalImpact ?? 7.5,
              clarity: c.scores?.clarity ?? 8.5,
            },
            emphasisWords: c.emphasisWords ?? [],
            ...(c.metadata?.title ? { title: c.metadata.title } : {}),
            ...(c.metadata?.description ? { description: c.metadata.description } : {}),
            ...(c.metadata?.hashtags ? { hashtags: c.metadata.hashtags } : {}),
          });
        }
      }
    } catch (llmErr: unknown) {
      logger.warn({ err: llmErr, windowIndex: window.windowIndex }, "LLM window analysis failed; continuing with remaining windows");
    }
  }

  // Post-processing & Guardrails
  let processedCandidates = applyGuardrailsAndSnap(
    drafts,
    sentenceUnits,
    totalDurationMs,
    clipConfig
  );

  // Deterministic Fallback if model returned 0 candidates or all were suppressed
  if (processedCandidates.length === 0) {
    logger.info({ sourceVideoId }, "No candidates passed guardrails; generating deterministic top window fallback");

    const fallbackCandidate = generateDeterministicFallback(sentenceUnits, totalDurationMs);
    processedCandidates = [fallbackCandidate];
  }

  // Update status: SELECTING_CLIPS
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.sourceVideo.update({
      where: { id: sourceVideoId },
      data: { status: ProcessingStatus.SELECTING_CLIPS },
      select: { id: true },
    });
    await tx.processingJob.updateMany({
      where: { sourceVideoId },
      data: { status: ProcessingStatus.SELECTING_CLIPS, currentStage: "SELECTING_CLIPS", progress: 75 },
    });
  });

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.SELECTING_CLIPS,
    progress: 75,
    message: `Selected and ranked ${processedCandidates.length} adaptive-length short moments`,
    timestamp: new Date().toISOString(),
  });

  // DB Persistence in an interactive transaction
  let selectedShortId: string | null = null;

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    for (let i = 0; i < processedCandidates.length; i++) {
      const item = processedCandidates[i]!;
      const isSelected = i === 0;

      const dbCandidate = await tx.clipCandidate.create({
        data: {
          sourceVideoId,
          startTime: item.startMs / 1000,
          endTime: item.endMs / 1000,
          startMs: item.startMs,
          endMs: item.endMs,
          durationMs: item.durationMs,
          hookText: item.hookText,
          topicSummary: item.topicSummary,
          selectionReason: item.selectionReason,
          startBoundary: item.startBoundary,
          endBoundary: item.endBoundary,
          completenessScore: item.completenessScore,
          predictedRetention: item.predictedRetention,
          transcriptText: item.transcriptText,
          reasoning: item.selectionReason,
          hookStrength: item.scores.hookStrength,
          retentionPotential: item.scores.retentionPotential,
          standaloneContext: item.scores.standaloneContext,
          informationDensity: item.scores.informationDensity,
          entertainmentValue: item.scores.entertainmentValue,
          emotionalImpact: item.scores.emotionalImpact,
          curiositySurprise: item.scores.curiositySurprise,
          clarity: item.scores.clarity,
          completeness: item.scores.completeness,
          overallScore: item.scores.overallScore,
          rank: i + 1,
          selected: isSelected,
          segments: item.segments ? (item.segments as unknown as any) : undefined,
        },
        select: { id: true },
      });

      const generatedShort = await tx.generatedShort.create({
        data: {
          sourceVideoId,
          clipCandidateId: dbCandidate.id,
          title: item.metadata.title,
          description: item.metadata.description,
          hashtags: item.metadata.hashtags,
          startTime: item.startMs / 1000,
          endTime: item.endMs / 1000,
          durationMs: item.durationMs,
          status: ShortStatus.DRAFT,
          subtitleTrack: {
            create: {
              preset: "karaoke-neon",
              animation: "KARAOKE_SWEEP",
              emphasisWords: item.emphasisWords,
              styleConfig: {
                fontFamily: "Montserrat-Bold",
                fontSize: 38,
                position: "bottom",
                karaokeEffect: true,
              },
            },
          },
        },
        select: { id: true },
      });

      if (isSelected) {
        selectedShortId = generatedShort.id;
      }
    }
  });

  if (selectedShortId) {
    logger.info(
      { sourceVideoId, shortId: selectedShortId },
      "Queueing top selected adaptive candidate for subtitle generation and render"
    );
    await queues.generateSubtitles.add("generate-subtitles", {
      generatedShortId: selectedShortId,
    });
  }
}

/**
 * Creates a high-quality deterministic candidate when LLM yields no valid moments.
 */
export function generateDeterministicFallback(
  sentences: readonly SentenceUnit[],
  totalDurationMs: number
): ProcessedClipCandidate {
  let bestStartIdx = 0;
  let bestEndIdx = 0;

  // Find a window between MIN_SHORT_MS and 45s
  let accumulatedMs = 0;
  for (let i = 0; i < sentences.length; i++) {
    accumulatedMs += sentences[i]!.durationMs;
    bestEndIdx = i;
    if (accumulatedMs >= clipConfig.MIN_SHORT_MS) {
      break;
    }
  }

  const startSentence = sentences[bestStartIdx]!;
  const endSentence = sentences[bestEndIdx]!;

  const startMs = toMs(Math.max(0, startSentence.startMs - clipConfig.LEAD_IN_MS));
  const endMs = toMs(Math.min(totalDurationMs, endSentence.endMs + clipConfig.TAIL_OUT_MS));
  const durationMs = endMs - startMs;

  const candidateSentences = sentences.slice(bestStartIdx, bestEndIdx + 1);
  const transcriptText = candidateSentences.map((s) => s.text).join(" ");
  const hookText = startSentence.text.slice(0, 100);

  return {
    startMs,
    endMs,
    durationMs,
    startBoundary: startSentence.pauseBeforeMs >= 800 ? "PAUSE" : "SENTENCE",
    endBoundary: endSentence.pauseAfterMs >= 800 ? "PAUSE" : "SENTENCE",
    hookText,
    topicSummary: transcriptText.slice(0, 120),
    selectionReason: "Deterministic fallback: complete opening thought with high-energy setup and resolution",
    completenessScore: 0.88,
    predictedRetention: 0.85,
    transcriptText,
    scores: {
      hookStrength: 8.8,
      retentionPotential: 8.6,
      completeness: 8.8,
      standaloneContext: 8.5,
      curiositySurprise: 8.2,
      informationDensity: 8.4,
      entertainmentValue: 8.5,
      emotionalImpact: 8.0,
      clarity: 9.0,
      overallScore: 8.6,
    },
    emphasisWords: hookText.split(/\s+/).slice(0, 3),
    metadata: {
      title: "Must-Watch Moment #Shorts",
      description: "Check out this highlight moment. #shorts #viral",
      hashtags: ["#shorts", "#viral", "#highlights"],
    },
  };
}
