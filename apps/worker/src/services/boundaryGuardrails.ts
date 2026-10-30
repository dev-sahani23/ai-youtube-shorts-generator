import {
  BoundaryType,
  type Ms,
  toMs,
  clipConfig,
  type ClipConfig,
} from "@youtube-short/shared";
import type { SentenceUnit } from "./sentenceSegmenter.js";

// Conjunctions, prepositions and incomplete clause markers that should not end a clip
export const INCOMPLETE_ENDING_WORDS = new Set([
  "and",
  "but",
  "or",
  "so",
  "because",
  "although",
  "though",
  "while",
  "whereas",
  "if",
  "unless",
  "that",
  "which",
  "who",
  "whom",
  "whose",
  "as",
  "since",
  "until",
  "till",
  "than",
  "whether",
  "like",
  "with",
  "to",
  "for",
  "in",
  "at",
  "by",
  "from",
  "about",
  "into",
  "through",
  "during",
  "before",
  "after",
  "above",
  "below",
]);

export interface CandidateWindowDraft {
  startSentenceIndex: number;
  endSentenceIndex: number;
  hookText: string;
  topicSummary: string;
  selectionReason: string;
  completenessScore: number;
  predictedRetention: number;
  scores: {
    hookStrength: number;
    retentionPotential: number;
    completeness: number;
    standaloneContext: number;
    curiositySurprise: number;
    informationDensity: number;
    entertainmentValue: number;
    emotionalImpact: number;
    clarity: number;
    overallScore?: number | undefined;
  };
  emphasisWords: string[];
  segments?: Array<{ startMs: number; endMs: number; label?: string | undefined }> | undefined;
  title?: string | undefined;
  description?: string | undefined;
  hashtags?: string[] | undefined;
  seriesId?: string | undefined;
  partIndex?: number | undefined;
}

export interface ProcessedClipCandidate {
  startMs: Ms;
  endMs: Ms;
  durationMs: number;
  startBoundary: BoundaryType;
  endBoundary: BoundaryType;
  hookText: string;
  topicSummary: string;
  selectionReason: string;
  completenessScore: number;
  predictedRetention: number;
  transcriptText: string;
  scores: {
    hookStrength: number;
    retentionPotential: number;
    completeness: number;
    standaloneContext: number;
    curiositySurprise: number;
    informationDensity: number;
    entertainmentValue: number;
    emotionalImpact: number;
    clarity: number;
    overallScore: number;
  };
  emphasisWords: string[];
  segments?: Array<{ startMs: number; endMs: number }> | undefined;
  metadata: {
    title: string;
    description: string;
    hashtags: string[];
  };
}

/**
 * Checks whether the sentence ends on an incomplete thought (conjunction or dangling clause).
 */
export function endsWithIncompleteClause(sentence: SentenceUnit): boolean {
  const text = sentence.text.trim();
  if (text.endsWith("...") || text.endsWith(",") || text.endsWith("-") || text.endsWith(":")) {
    return true;
  }
  const cleanWords = text
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  if (cleanWords.length === 0) return true;
  const lastWord = cleanWords[cleanWords.length - 1]!;
  return INCOMPLETE_ENDING_WORDS.has(lastWord);
}

/**
 * Calculates weighted composite score according to configurable ranking weights.
 */
export function computeCompositeScore(
  scores: {
    hookStrength: number;
    retentionPotential: number;
    completeness: number;
    standaloneContext: number;
    curiositySurprise: number;
    informationDensity: number;
    entertainmentValue: number;
    emotionalImpact: number;
    clarity: number;
  },
  weights = clipConfig.RANKING_WEIGHTS
): number {
  const total =
    scores.hookStrength * weights.hookStrength +
    scores.retentionPotential * weights.retentionPotential +
    scores.completeness * weights.completeness +
    scores.standaloneContext * weights.standaloneContext +
    scores.curiositySurprise * weights.curiositySurprise +
    scores.informationDensity * weights.informationDensity +
    scores.entertainmentValue * weights.entertainmentValue +
    scores.emotionalImpact * weights.emotionalImpact +
    scores.clarity * weights.clarity;

  return Math.round(total * 10) / 10;
}

/**
 * Post-processes candidate windows with snapping, extension/tightening, completeness checks, and NMS.
 */
export function applyGuardrailsAndSnap(
  drafts: readonly CandidateWindowDraft[],
  sentences: readonly SentenceUnit[],
  totalVideoDurationMs: number,
  config: ClipConfig = clipConfig
): ProcessedClipCandidate[] {
  if (sentences.length === 0 || drafts.length === 0) {
    return [];
  }

  const validCandidates: ProcessedClipCandidate[] = [];

  for (const draft of drafts) {
    // 1. Guardrail: completeness score check
    if (draft.completenessScore < config.MIN_COMPLETENESS) {
      continue;
    }

    let startIdx = Math.max(0, Math.min(draft.startSentenceIndex, sentences.length - 1));
    let endIdx = Math.max(startIdx, Math.min(draft.endSentenceIndex, sentences.length - 1));

    // 2. Reject if end sentence ends with incomplete clause or trailing conjunction
    let endSentence = sentences[endIdx]!;
    if (endsWithIncompleteClause(endSentence)) {
      // Attempt to tighten to previous sentence or extend to next sentence
      if (endIdx + 1 < sentences.length && !endsWithIncompleteClause(sentences[endIdx + 1]!)) {
        endIdx++;
        endSentence = sentences[endIdx]!;
      } else if (endIdx > startIdx && !endsWithIncompleteClause(sentences[endIdx - 1]!)) {
        endIdx--;
        endSentence = sentences[endIdx]!;
      } else {
        // Cannot cleanly resolve end clause
        continue;
      }
    }

    const startSentence = sentences[startIdx]!;

    // 3. Initial raw boundary timestamps
    let startMs = startSentence.startMs;
    let endMs = endSentence.endMs;

    // Boundary types identification
    let startBoundary: BoundaryType = BoundaryType.SENTENCE;
    if (startSentence.pauseBeforeMs >= 1000) {
      startBoundary = BoundaryType.PAUSE;
    } else if (startSentence.boundaryHint?.includes("topic marker")) {
      startBoundary = BoundaryType.TOPIC_SHIFT;
    }

    let endBoundary: BoundaryType = BoundaryType.SENTENCE;
    if (endSentence.pauseAfterMs >= 1000) {
      endBoundary = BoundaryType.PAUSE;
    }

    // 4. Snap to nearest pause within SNAP_TOLERANCE_MS and apply lead-in / tail-out
    if (startSentence.pauseBeforeMs > 0 && startSentence.pauseBeforeMs <= config.SNAP_TOLERANCE_MS) {
      startBoundary = BoundaryType.PAUSE;
    }
    if (endSentence.pauseAfterMs > 0 && endSentence.pauseAfterMs <= config.SNAP_TOLERANCE_MS) {
      endBoundary = BoundaryType.PAUSE;
    }

    // Apply lead-in & tail-out so speech never clips mid-phoneme
    const prevSentenceEndMs = startIdx > 0 ? sentences[startIdx - 1]!.endMs : 0;
    const nextSentenceStartMs = endIdx + 1 < sentences.length ? sentences[endIdx + 1]!.startMs : totalVideoDurationMs;

    const adjustedStartMs = toMs(Math.max(prevSentenceEndMs, startMs - config.LEAD_IN_MS));
    const adjustedEndMs = toMs(Math.min(nextSentenceStartMs, Math.min(totalVideoDurationMs, endMs + config.TAIL_OUT_MS)));

    let durationMs = adjustedEndMs - adjustedStartMs;

    // 5. Duration Guardrails: MIN_SHORT_MS
    if (durationMs < config.MIN_SHORT_MS) {
      // Attempt to extend forward to reach MIN_SHORT_MS
      let extendedEndIdx = endIdx;
      while (extendedEndIdx + 1 < sentences.length) {
        extendedEndIdx++;
        const candidateEnd = sentences[extendedEndIdx]!.endMs + config.TAIL_OUT_MS;
        if (candidateEnd - adjustedStartMs >= config.MIN_SHORT_MS && !endsWithIncompleteClause(sentences[extendedEndIdx]!)) {
          endIdx = extendedEndIdx;
          break;
        }
      }

      // If still under MIN_SHORT_MS, attempt to extend backward
      if (sentences[endIdx]!.endMs + config.TAIL_OUT_MS - adjustedStartMs < config.MIN_SHORT_MS) {
        let extendedStartIdx = startIdx;
        while (extendedStartIdx > 0) {
          extendedStartIdx--;
          startIdx = extendedStartIdx;
          const candidateStart = Math.max(0, sentences[startIdx]!.startMs - config.LEAD_IN_MS);
          if (sentences[endIdx]!.endMs + config.TAIL_OUT_MS - candidateStart >= config.MIN_SHORT_MS) {
            break;
          }
        }
      }

      endSentence = sentences[endIdx]!;
      endMs = endSentence.endMs;
      const recheckedStartMs = toMs(Math.max(startIdx > 0 ? sentences[startIdx - 1]!.endMs : 0, sentences[startIdx]!.startMs - config.LEAD_IN_MS));
      const recheckedEndMs = toMs(
        Math.min(
          endIdx + 1 < sentences.length ? sentences[endIdx + 1]!.startMs : totalVideoDurationMs,
          endMs + config.TAIL_OUT_MS
        )
      );
      durationMs = recheckedEndMs - recheckedStartMs;

      if (durationMs < config.MIN_SHORT_MS) {
        // Cannot complete extension to minimum duration; reject
        continue;
      }
    }

    // 6. Duration Guardrails: MAX_SHORT_MS
    if (durationMs > config.MAX_SHORT_MS) {
      // Tighten by searching for the best internal sentence boundary where duration <= MAX
      let tightenedEndIdx = endIdx;
      while (tightenedEndIdx > startIdx) {
        tightenedEndIdx--;
        const testEndMs = toMs(
          Math.min(totalVideoDurationMs, sentences[tightenedEndIdx]!.endMs + config.TAIL_OUT_MS)
        );
        if (testEndMs - adjustedStartMs <= config.MAX_SHORT_MS) {
          if (!endsWithIncompleteClause(sentences[tightenedEndIdx]!)) {
            endIdx = tightenedEndIdx;
            break;
          }
        }
      }

      endSentence = sentences[endIdx]!;
      endMs = endSentence.endMs;
      const recheckedEndMs = toMs(
        Math.min(
          endIdx + 1 < sentences.length ? sentences[endIdx + 1]!.startMs : totalVideoDurationMs,
          endMs + config.TAIL_OUT_MS
        )
      );
      durationMs = recheckedEndMs - adjustedStartMs;

      if (durationMs > config.MAX_SHORT_MS) {
        // Still exceeds max; skip candidate
        continue;
      }
    }

    const finalStartMs = toMs(Math.max(startIdx > 0 ? sentences[startIdx - 1]!.endMs : 0, sentences[startIdx]!.startMs - config.LEAD_IN_MS));
    const finalEndMs = toMs(
      Math.min(
        endIdx + 1 < sentences.length ? sentences[endIdx + 1]!.startMs : totalVideoDurationMs,
        sentences[endIdx]!.endMs + config.TAIL_OUT_MS
      )
    );
    const finalDurationMs = finalEndMs - finalStartMs;

    // Collect transcript text
    const candidateSentences = sentences.slice(startIdx, endIdx + 1);
    const transcriptText = candidateSentences.map((s) => s.text).join(" ");

    // Scores
    const completeness = Math.max(0, Math.min(10, draft.completenessScore * 10));
    const scores = {
      hookStrength: draft.scores.hookStrength,
      retentionPotential: draft.scores.retentionPotential,
      completeness,
      standaloneContext: draft.scores.standaloneContext,
      curiositySurprise: draft.scores.curiositySurprise,
      informationDensity: draft.scores.informationDensity,
      entertainmentValue: draft.scores.entertainmentValue,
      emotionalImpact: draft.scores.emotionalImpact,
      clarity: draft.scores.clarity,
      overallScore: 0,
    };
    scores.overallScore = computeCompositeScore(scores, config.RANKING_WEIGHTS);

    const title = draft.title || `${draft.hookText.slice(0, 50)}... #Shorts`;
    const description = draft.description || `${draft.topicSummary}\n\n#Shorts #Viral`;
    const hashtags = draft.hashtags && draft.hashtags.length > 0 ? draft.hashtags : ["#shorts", "#viral"];

    validCandidates.push({
      startMs: finalStartMs,
      endMs: finalEndMs,
      durationMs: finalDurationMs,
      startBoundary,
      endBoundary,
      hookText: draft.hookText || candidateSentences[0]?.text.slice(0, 100) || "",
      topicSummary: draft.topicSummary || transcriptText.slice(0, 150),
      selectionReason:
        draft.selectionReason ||
        `Complete self-contained moment (${(finalDurationMs / 1000).toFixed(0)}s) starting with hook and ending on resolved sentence boundary.`,
      completenessScore: draft.completenessScore,
      predictedRetention: draft.predictedRetention,
      transcriptText,
      scores,
      emphasisWords: draft.emphasisWords,
      ...(draft.segments ? { segments: draft.segments.map((s) => ({ startMs: s.startMs, endMs: s.endMs })) } : {}),
      metadata: {
        title,
        description,
        hashtags,
      },
    });
  }

  // 7. Sort by overallScore descending
  validCandidates.sort((a, b) => b.scores.overallScore - a.scores.overallScore);

  // 8. Greedy Non-Max Suppression (IoU / Overlap > 30% dropped)
  const nonOverlapping: ProcessedClipCandidate[] = [];

  for (const candidate of validCandidates) {
    let hasHighOverlap = false;

    for (const kept of nonOverlapping) {
      const overlapStart = Math.max(candidate.startMs, kept.startMs);
      const overlapEnd = Math.min(candidate.endMs, kept.endMs);
      const overlapMs = Math.max(0, overlapEnd - overlapStart);

      if (overlapMs > 0) {
        const minDuration = Math.min(candidate.durationMs, kept.durationMs);
        const overlapRatio = overlapMs / minDuration;

        if (overlapRatio > 0.3) {
          hasHighOverlap = true;
          break;
        }
      }
    }

    if (!hasHighOverlap) {
      nonOverlapping.push(candidate);
      if (nonOverlapping.length >= config.TOP_K) {
        break;
      }
    }
  }

  return nonOverlapping;
}
