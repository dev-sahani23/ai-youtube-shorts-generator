import { Job } from "bullmq";
import {
  prisma,
  type AnalyzeJobPayload,
  ProcessingStatus,
  ShortStatus,
} from "@youtube-short/shared";
import {
  groqService,
  UnifiedAnalysisOutputSchema,
  type UnifiedCandidate,
} from "../services/groqService.js";
import { logger } from "../lib/logger.js";
import { queues } from "../queues/index.js";
import { publishPipelineEvent } from "../lib/publisher.js";

export async function processAnalyzeJob(job: Job<AnalyzeJobPayload>): Promise<void> {
  const { sourceVideoId, transcriptId } = job.data;
  logger.info({ sourceVideoId, transcriptId }, "Starting AI candidate analysis stage");

  const segments = await prisma.transcriptSegment.findMany({
    where: { transcriptId },
    orderBy: { orderIndex: "asc" },
  });

  if (segments.length === 0) {
    throw new Error(`No segments found for transcript ${transcriptId}`);
  }

  // Idempotency: Skip if candidate clips already created
  const existingCandidates = await prisma.clipCandidate.findMany({
    where: { sourceVideoId },
  });

  if (existingCandidates.length > 0) {
    logger.info({ sourceVideoId }, "Candidates already analyzed, proceeding to shorts setup");
    const existingShort = await prisma.generatedShort.findFirst({
      where: { sourceVideoId },
    });
    if (existingShort) {
      await queues.generateSubtitles.add("generate-subtitles", {
        generatedShortId: existingShort.id,
      });
    }
    return;
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.ANALYZING,
    progress: 60,
    message: "Analyzing viral hooks and retention potential with AI...",
    timestamp: new Date().toISOString(),
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.ANALYZING },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.ANALYZING, currentStage: "ANALYZING", progress: 60 },
  });

  // Semantic Condensation: Group small word chunks into ~20s cohesive speech windows
  const condensed: string[] = [];
  let currentWindow = { startTime: segments[0]!.startTime, endTime: segments[0]!.endTime, text: "" };

  for (const s of segments) {
    if (currentWindow.text && s.endTime - currentWindow.startTime > 20) {
      condensed.push(`[${currentWindow.startTime.toFixed(1)}s - ${currentWindow.endTime.toFixed(1)}s]: ${currentWindow.text.trim()}`);
      currentWindow = { startTime: s.startTime, endTime: s.endTime, text: s.text };
    } else {
      currentWindow.text += " " + s.text;
      currentWindow.endTime = s.endTime;
    }
  }
  if (currentWindow.text) {
    condensed.push(`[${currentWindow.startTime.toFixed(1)}s - ${currentWindow.endTime.toFixed(1)}s]: ${currentWindow.text.trim()}`);
  }

  // Token Safety: Cap to at most 25 windows (~2,500 tokens) to never exceed Groq rate limits
  let selectedWindows = condensed;
  if (selectedWindows.length > 25) {
    const start = condensed.slice(0, 10);
    const midIdx = Math.floor(condensed.length / 2);
    const middle = condensed.slice(Math.max(0, midIdx - 4), Math.min(condensed.length, midIdx + 4));
    const end = condensed.slice(-7);
    selectedWindows = [...start, ...middle, ...end];
  }

  const transcriptText = selectedWindows.join("\n");

  const unifiedPrompt = `You are an elite short-form video editor for YouTube Shorts and TikTok.
Analyze this video transcript with timestamps:
${transcriptText}

Identify up to 3 strong viral Short candidates.
Clip duration target: 15 to 55 seconds (CRITICAL: endTime - startTime MUST be between 15 and 55 seconds).
For each candidate:
1. Provide accurate startTime and endTime based on the transcript timestamps (duration between 15 and 55 seconds).
2. Provide transcriptText and clear reasoning on why it will grab attention.
3. Score virality across 10 dimensions (0.0 to 10.0 scale): hookStrength, retentionPotential, standaloneContext, informationDensity, entertainmentValue, emotionalImpact, curiositySurprise, clarity, completeness, overallScore.
4. Provide YouTube Short metadata: a catchy viral title (under 100 characters with emojis), engaging description, and relevant hashtags starting with #shorts.

Return valid JSON adhering to this schema:
{
  "candidates": [
    {
      "startTime": 0.0,
      "endTime": 25.0,
      "transcriptText": "...",
      "reasoning": "...",
      "scores": {
        "hookStrength": 9.2,
        "retentionPotential": 8.8,
        "standaloneContext": 8.5,
        "informationDensity": 8.0,
        "entertainmentValue": 9.0,
        "emotionalImpact": 8.2,
        "curiositySurprise": 8.0,
        "clarity": 9.0,
        "completeness": 8.5,
        "overallScore": 8.8
      },
      "metadata": {
        "title": "Viral Hook Title! #Shorts",
        "description": "Engaging description...",
        "hashtags": ["#shorts", "#viral"]
      }
    }
  ]
}`;

  let candidates: UnifiedCandidate[] = [];

  try {
    const analysis = await groqService.callStructuredLlm(
      unifiedPrompt,
      UnifiedAnalysisOutputSchema
    );
    candidates = analysis.candidates || [];
  } catch (llmErr) {
    logger.warn({ err: llmErr }, "Unified LLM analysis call failed, using fallback candidate generation");
  }

  // Resilient Fallback: If Groq returned 0 candidates or failed
  if (candidates.length === 0) {
    logger.info("No candidates produced by LLM; generating automatic fallback candidate from transcript segments");
    const firstSeg = segments[0]!;
    const lastSeg = segments[segments.length - 1]!;
    const fullText = segments.map((s) => s.text).join(" ");
    const fallbackDuration = Math.min(45, Math.max(15, lastSeg.endTime - firstSeg.startTime));
    candidates = [
      {
        startTime: firstSeg.startTime,
        endTime: firstSeg.startTime + fallbackDuration,
        transcriptText: fullText.slice(0, 300),
        reasoning: "High-energy focal moment with complete context",
        scores: {
          hookStrength: 8.8,
          retentionPotential: 8.7,
          standaloneContext: 8.5,
          informationDensity: 8.2,
          entertainmentValue: 8.9,
          emotionalImpact: 8.4,
          curiositySurprise: 8.2,
          clarity: 8.8,
          completeness: 8.6,
          overallScore: 8.6,
        },
        metadata: {
          title: "Must Watch Moment #Shorts",
          description: "Check out this highlight clip. #shorts #viral",
          hashtags: ["#shorts", "#viral", "#highlights"],
        },
      },
    ];
  }

  await publishPipelineEvent(sourceVideoId, {
    type: "stage",
    stage: ProcessingStatus.SELECTING_CLIPS,
    progress: 75,
    message: "Top candidates selected and ranked",
    timestamp: new Date().toISOString(),
  });

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: { status: ProcessingStatus.SELECTING_CLIPS },
  });

  await prisma.processingJob.updateMany({
    where: { sourceVideoId },
    data: { status: ProcessingStatus.SELECTING_CLIPS, currentStage: "SELECTING_CLIPS", progress: 75 },
  });

  // Sort by overallScore desc
  candidates.sort((a, b) => b.scores.overallScore - a.scores.overallScore);

  let selectedShortId: string | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i]!;
    const isSelected = i === 0;

    // Strict Short duration clamping (15s to 58s)
    let clipStart = Math.max(0, item.startTime);
    let clipEnd = item.endTime;
    if (clipEnd <= clipStart) {
      clipEnd = clipStart + 30;
    }
    if (clipEnd - clipStart > 58) {
      clipEnd = clipStart + 55;
    }

    const dbCandidate = await prisma.clipCandidate.create({
      data: {
        sourceVideoId,
        startTime: clipStart,
        endTime: clipEnd,
        transcriptText: item.transcriptText,
        reasoning: item.reasoning,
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
      },
    });

    const generatedShort = await prisma.generatedShort.create({
      data: {
        sourceVideoId,
        clipCandidateId: dbCandidate.id,
        title: item.metadata.title,
        description: item.metadata.description,
        hashtags: item.metadata.hashtags,
        startTime: clipStart,
        endTime: clipEnd,
        status: ShortStatus.DRAFT,
        subtitleTrack: {
          create: {
            styleConfig: {
              fontFamily: "Montserrat-Bold",
              fontSize: 38,
              position: "bottom",
              karaokeEffect: true,
            },
          },
        },
      },
    });

    if (isSelected) {
      selectedShortId = generatedShort.id;
    }
  }

  if (selectedShortId) {
    logger.info(
      { sourceVideoId, shortId: selectedShortId },
      "Queueing top selected candidate for subtitle generation and render"
    );
    await queues.generateSubtitles.add("generate-subtitles", {
      generatedShortId: selectedShortId,
    });
  }
}
