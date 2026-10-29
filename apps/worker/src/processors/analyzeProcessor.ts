import { Job } from "bullmq";
import {
  prisma,
  type AnalyzeJobPayload,
  ProcessingStatus,
  ShortStatus,
} from "@youtube-short/shared";
import {
  groqService,
  CandidateGenerationOutputSchema,
  CandidateScoresSchema,
  ClipMetadataOutputSchema,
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
  } else {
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

    // Semantic Chunking: combine consecutive segments into windows under ~500 words
    const transcriptText = segments
      .map((s) => `[${s.startTime.toFixed(1)}s - ${s.endTime.toFixed(1)}s]: ${s.text}`)
      .join("\n");

    // Stage 1: Candidate Generation
    const candidatePrompt = `Here is a transcript slice with timestamps:
${transcriptText}

Identify up to 3 strong viral Short candidates (duration between 15 and 60 seconds). For each candidate return:
- startTime (float)
- endTime (float)
- transcriptText (the exact text in that range)
- reasoning (why this has high viral potential)
Format as JSON: { "candidates": [ ... ] }`;

    const generated = await groqService.callStructuredLlm(
      candidatePrompt,
      CandidateGenerationOutputSchema
    );

    await publishPipelineEvent(sourceVideoId, {
      type: "stage",
      stage: ProcessingStatus.SELECTING_CLIPS,
      progress: 75,
      message: "Scoring and ranking top short clip candidates...",
      timestamp: new Date().toISOString(),
    });

    await prisma.sourceVideo.update({
      where: { id: sourceVideoId },
      data: { status: ProcessingStatus.SELECTING_CLIPS },
    });

    // Stage 2: Score and Rank Candidates
    const candidatesWithScores = [];
    for (const cand of generated.candidates) {
      const scorePrompt = `Score this short clip candidate on a 0-10 scale across dimensions:
Clip: "${cand.transcriptText}" (from ${cand.startTime}s to ${cand.endTime}s)
Reasoning: ${cand.reasoning}

Evaluate:
- hookStrength (0-10)
- retentionPotential (0-10)
- standaloneContext (0-10)
- informationDensity (0-10)
- entertainmentValue (0-10)
- emotionalImpact (0-10)
- curiositySurprise (0-10)
- clarity (0-10)
- completeness (0-10)
- overallScore (0-10, weighted composite)`;

      const scores = await groqService.callStructuredLlm(scorePrompt, CandidateScoresSchema);
      candidatesWithScores.push({ ...cand, scores });
    }

    // Sort by overallScore desc and select top N (top 2 for prototype)
    candidatesWithScores.sort((a, b) => b.scores.overallScore - a.scores.overallScore);

    for (let i = 0; i < candidatesWithScores.length; i++) {
      const item = candidatesWithScores[i]!;
      const isSelected = i === 0; // Select top candidate for automatic initial render

      // Generate metadata (Title, description, hashtags)
      const metaPrompt = `Create a viral YouTube Short title (max 100 chars), engaging description (max 500 chars), and hashtags for:
Clip text: "${item.transcriptText}"
Reasoning: ${item.reasoning}
Format as JSON: { "title": "...", "description": "...", "hashtags": ["#shorts", ...] }`;

      const metadata = await groqService.callStructuredLlm(metaPrompt, ClipMetadataOutputSchema);

      const dbCandidate = await prisma.clipCandidate.create({
        data: {
          sourceVideoId,
          startTime: item.startTime,
          endTime: item.endTime,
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

      // Create initial GeneratedShort record
      const generatedShort = await prisma.generatedShort.create({
        data: {
          sourceVideoId,
          clipCandidateId: dbCandidate.id,
          title: metadata.title,
          description: metadata.description,
          hashtags: metadata.hashtags,
          startTime: item.startTime,
          endTime: item.endTime,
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
        logger.info(
          { sourceVideoId, shortId: generatedShort.id },
          "Queueing top selected candidate for subtitle generation and render"
        );
        await queues.generateSubtitles.add("generate-subtitles", {
          generatedShortId: generatedShort.id,
        });
      }
    }
  }
}
