import type { SubtitleChunk, SubtitleWord } from "@youtube-short/shared";

export interface RawWordInput {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
}

export interface ChunkerOptions {
  readonly maxWordsPerChunk?: number;
  readonly maxCharsPerLine?: number;
  readonly minDisplayMs?: number;
  readonly preRollMs?: number;
  readonly tailOutMs?: number;
  readonly cleanFillers?: boolean;
  readonly uppercase?: boolean;
  readonly emphasisWords?: readonly string[];
}

const TERMINAL_PUNCTUATION_REGEX = /[.!?।]$/;
const CLAUSE_PUNCTUATION_REGEX = /[,;:\-–—]$/;
const FILLER_WORDS = new Set(["um", "uh", "er", "ah", "hmm", "like"]);
const SUPERLATIVE_WORDS = new Set([
  "best",
  "worst",
  "huge",
  "massive",
  "insane",
  "crazy",
  "secret",
  "viral",
  "never",
  "always",
  "first",
  "stop",
  "every",
  "only",
  "free",
  "fast",
  "money",
  "rich",
  "success",
]);

/**
 * Phrase-aware chunking for 9:16 Shorts subtitles.
 * Re-bases word timings to 0 relative to clip start and produces compact, readable 1-2 line chunks.
 */
export function chunkWordsIntoPhrases(
  words: readonly RawWordInput[],
  clipStartMs: number,
  clipDurationMs: number,
  options: ChunkerOptions = {}
): SubtitleChunk[] {
  const maxWordsPerChunk = options.maxWordsPerChunk ?? 4;
  const maxCharsPerLine = options.maxCharsPerLine ?? 18;
  const minDisplayMs = options.minDisplayMs ?? 450;
  const preRollMs = options.preRollMs ?? 40;
  const tailOutMs = options.tailOutMs ?? 120;
  const cleanFillers = options.cleanFillers ?? false;
  const uppercase = options.uppercase ?? false;
  const emphasisSet = new Set((options.emphasisWords ?? []).map((w) => w.trim().toLowerCase()));

  // 1. Re-base word timings relative to clip start (clipStartMs -> 0)
  const rebasedWords: Array<{ text: string; startMs: number; endMs: number; emphasis: boolean }> = [];

  for (const w of words) {
    const rawText = w.text.trim();
    if (!rawText) continue;

    const lowerClean = rawText.toLowerCase().replace(/[^\w]/g, "");

    // Optional filler cleanup (display only)
    if (cleanFillers && FILLER_WORDS.has(lowerClean)) {
      continue;
    }

    const startRel = Math.max(0, w.startMs - clipStartMs);
    const endRel = Math.max(startRel + 10, w.endMs - clipStartMs);

    // Skip words entirely outside clip duration
    if (startRel >= clipDurationMs) {
      continue;
    }

    // Keyword emphasis detection: LLM flag, all-caps, numbers, or superlatives
    let isEmphasis = false;
    if (emphasisSet.has(lowerClean)) {
      isEmphasis = true;
    } else if (/\d/.test(rawText)) {
      isEmphasis = true; // Numbers / statistics
    } else if (rawText.length >= 2 && rawText === rawText.toUpperCase() && /[A-Z]/.test(rawText)) {
      isEmphasis = true; // Native ALL-CAPS
    } else if (SUPERLATIVE_WORDS.has(lowerClean)) {
      isEmphasis = true;
    }

    const displayText = uppercase ? rawText.toUpperCase() : rawText;

    rebasedWords.push({
      text: displayText,
      startMs: startRel,
      endMs: Math.min(clipDurationMs, endRel),
      emphasis: isEmphasis,
    });
  }

  if (rebasedWords.length === 0) {
    return [];
  }

  // 2. Phrase-aware chunk boundary grouping
  const rawChunks: Array<Array<{ text: string; startMs: number; endMs: number; emphasis: boolean }>> = [];
  let currentGroup: Array<{ text: string; startMs: number; endMs: number; emphasis: boolean }> = [];

  for (let i = 0; i < rebasedWords.length; i++) {
    const word = rebasedWords[i]!;
    currentGroup.push(word);

    const nextWord = rebasedWords[i + 1];
    const isLastWord = i === rebasedWords.length - 1;

    let shouldBreak = false;

    if (isLastWord) {
      shouldBreak = true;
    } else if (nextWord) {
      const pauseGap = nextWord.startMs - word.endMs;
      const endsWithSentence = TERMINAL_PUNCTUATION_REGEX.test(word.text);
      const endsWithClause = CLAUSE_PUNCTUATION_REGEX.test(word.text);

      // Check remaining words to prevent 1-word orphans
      const remainingWords = rebasedWords.length - (i + 1);

      if (endsWithSentence) {
        shouldBreak = true;
      } else if (endsWithClause && currentGroup.length >= 2) {
        shouldBreak = true;
      } else if (pauseGap >= 250 && currentGroup.length >= 2) {
        shouldBreak = true;
      } else if (currentGroup.length >= maxWordsPerChunk) {
        // Only break if we don't leave a 1-word orphan right after, unless next word has long pause
        if (remainingWords === 1) {
          if (pauseGap < 300) {
            // Keep the orphan with this chunk or break earlier
            shouldBreak = false;
          } else {
            shouldBreak = true;
          }
        } else {
          shouldBreak = true;
        }
      }
    }

    if (shouldBreak && currentGroup.length > 0) {
      rawChunks.push(currentGroup);
      currentGroup = [];
    }
  }

  // 3. Line formatting & Timing adjustment
  const chunks: SubtitleChunk[] = [];

  for (let idx = 0; idx < rawChunks.length; idx++) {
    const group = rawChunks[idx]!;
    const firstWord = group[0]!;
    const lastWord = group[group.length - 1]!;

    // Timing with pre-roll and tail-out
    let chunkStart = Math.max(0, firstWord.startMs - preRollMs);
    let chunkEnd = Math.min(clipDurationMs, lastWord.endMs + tailOutMs);

    // Minimum display duration
    if (chunkEnd - chunkStart < minDisplayMs) {
      chunkEnd = Math.min(clipDurationMs, chunkStart + minDisplayMs);
    }

    // Format words into <= 2 lines of <= maxCharsPerLine
    const lines: string[] = [];
    let line1 = "";
    let line2 = "";

    for (const w of group) {
      if (!line1) {
        line1 = w.text;
      } else if (line1.length + 1 + w.text.length <= maxCharsPerLine && !line2) {
        line1 += " " + w.text;
      } else if (!line2) {
        line2 = w.text;
      } else {
        line2 += " " + w.text;
      }
    }

    lines.push(line1);
    if (line2) {
      lines.push(line2);
    }

    const chunkWords: SubtitleWord[] = group.map((w) => ({
      text: w.text,
      startMs: w.startMs,
      endMs: w.endMs,
      emphasis: w.emphasis,
    }));

    chunks.push({
      index: idx,
      startMs: chunkStart,
      endMs: chunkEnd,
      lines: lines as [string] | [string, string],
      words: chunkWords,
    });
  }

  // 4. Resolve overlaps and snap small gaps (< 80ms) to remove flicker
  for (let i = 0; i < chunks.length - 1; i++) {
    const curr = chunks[i]!;
    const next = chunks[i + 1]!;

    if (curr.endMs > next.startMs) {
      // Overlap: clamp current end to next start
      curr.endMs = next.startMs;
    } else {
      const gap = next.startMs - curr.endMs;
      if (gap > 0 && gap < 80) {
        // Snap to remove flicker
        curr.endMs = next.startMs;
      }
    }
  }

  return chunks;
}

