import type { Ms } from "@youtube-short/shared";
import { toMs, clipConfig } from "@youtube-short/shared";

export interface WordTiming {
  readonly text: string;
  readonly startMs: Ms;
  readonly endMs: Ms;
}

export interface SentenceUnit {
  readonly index: number;
  readonly startMs: Ms;
  readonly endMs: Ms;
  readonly durationMs: number;
  readonly text: string;
  readonly words: readonly WordTiming[];
  readonly speakingRateWordsPerSec: number;
  readonly pauseBeforeMs: number;
  readonly pauseAfterMs: number;
  readonly boundaryHint?: string;
}

export interface TopicWindow {
  readonly windowIndex: number;
  readonly sentences: readonly SentenceUnit[];
  readonly startSentenceIndex: number;
  readonly endSentenceIndex: number;
  readonly startMs: Ms;
  readonly endMs: Ms;
  readonly totalWords: number;
}

// Discourse markers indicating narrative shift
const DISCOURSE_MARKERS = [
  "so",
  "now",
  "next",
  "the point is",
  "here's the thing",
  "but wait",
  "and that's why",
  "in fact",
  "suddenly",
  "remember",
  "look",
  "listen",
];

const TERMINAL_PUNCTUATION_REGEX = /[.!?।]$/;

/**
 * Builds coherent sentence units from transcript segments and word timestamps.
 * Splits on punctuation or on silent pauses exceeding PAUSE_SPLIT_MS.
 */
export function buildSentenceUnits(
  rawSegments: ReadonlyArray<{
    readonly startTime: number;
    readonly endTime: number;
    readonly text: string;
    readonly words?: unknown;
  }>,
  pauseSplitMs = clipConfig.PAUSE_SPLIT_MS
): SentenceUnit[] {
  // 1. Flatten all words with validated millisecond timestamps
  const allWords: WordTiming[] = [];

  for (const seg of rawSegments) {
    if (Array.isArray(seg.words) && seg.words.length > 0) {
      for (const w of seg.words as Array<{ word?: string; text?: string; start: number; end: number }>) {
        const wordText = (w.word ?? w.text ?? "").trim();
        if (wordText) {
          const sMs = toMs(Math.max(0, w.start * 1000));
          const eMs = toMs(Math.max(sMs + 10, w.end * 1000));
          allWords.push({ text: wordText, startMs: sMs, endMs: eMs });
        }
      }
    } else {
      // Fallback: Segment text split without individual word timings
      const split = seg.text.trim().split(/\s+/).filter(Boolean);
      const segStartMs = toMs(Math.max(0, seg.startTime * 1000));
      const segEndMs = toMs(Math.max(segStartMs + 100, seg.endTime * 1000));
      const totalDur = segEndMs - segStartMs;
      const wordDur = Math.max(50, Math.floor(totalDur / Math.max(1, split.length)));

      split.forEach((word, idx) => {
        const sMs = toMs(segStartMs + idx * wordDur);
        const eMs = toMs(Math.min(segEndMs, sMs + wordDur));
        allWords.push({ text: word, startMs: sMs, endMs: eMs });
      });
    }
  }

  if (allWords.length === 0) {
    return [];
  }

  // 2. Group words into sentences
  const sentenceUnits: SentenceUnit[] = [];
  let currentWords: WordTiming[] = [];

  for (let i = 0; i < allWords.length; i++) {
    const currentWord = allWords[i]!;
    currentWords.push(currentWord);

    const nextWord = allWords[i + 1];
    const isLastWord = i === allWords.length - 1;

    let shouldSplit = false;

    if (isLastWord) {
      shouldSplit = true;
    } else if (nextWord) {
      const pauseGapMs = nextWord.startMs - currentWord.endMs;
      const endsWithTerminal = TERMINAL_PUNCTUATION_REGEX.test(currentWord.text);

      if (endsWithTerminal) {
        shouldSplit = true;
      } else if (pauseGapMs >= pauseSplitMs && currentWords.length >= 3) {
        shouldSplit = true;
      }
    }

    if (shouldSplit && currentWords.length > 0) {
      const firstWord = currentWords[0]!;
      const lastWord = currentWords[currentWords.length - 1]!;
      const startMs = firstWord.startMs;
      const endMs = lastWord.endMs;
      const durationMs = Math.max(100, endMs - startMs);
      const text = currentWords.map((w) => w.text).join(" ");
      const speakingRateWordsPerSec =
        durationMs > 0 ? (currentWords.length / durationMs) * 1000 : 0;

      const prevSentence = sentenceUnits[sentenceUnits.length - 1];
      const pauseBeforeMs = prevSentence ? Math.max(0, startMs - prevSentence.endMs) : 0;
      const pauseAfterMs = nextWord ? Math.max(0, nextWord.startMs - endMs) : 0;

      // Detect boundary hints
      const hints: string[] = [];
      if (pauseBeforeMs >= 800) {
        hints.push(`pause ${(pauseBeforeMs / 1000).toFixed(1)}s`);
      }
      const lower = text.toLowerCase();
      for (const marker of DISCOURSE_MARKERS) {
        if (lower.startsWith(marker)) {
          hints.push(`topic marker "${marker}"`);
          break;
        }
      }

      sentenceUnits.push({
        index: sentenceUnits.length,
        startMs,
        endMs,
        durationMs,
        text,
        words: currentWords,
        speakingRateWordsPerSec,
        pauseBeforeMs,
        pauseAfterMs,
        ...(hints.length > 0 ? { boundaryHint: `[${hints.join(", ")}]` } : {}),
      });

      currentWords = [];
    }
  }

  return sentenceUnits;
}

/**
 * Groups sentences into sliding topic windows of approximately targetWords (~500 words, ~100 word overlap).
 */
export function buildTopicWindows(
  sentences: readonly SentenceUnit[],
  targetWords = 500,
  overlapWords = 100
): TopicWindow[] {
  if (sentences.length === 0) {
    return [];
  }

  const windows: TopicWindow[] = [];
  let startIndex = 0;

  while (startIndex < sentences.length) {
    const windowSentences: SentenceUnit[] = [];
    let wordCount = 0;
    let i = startIndex;

    while (i < sentences.length && wordCount < targetWords) {
      const sentence = sentences[i]!;
      windowSentences.push(sentence);
      wordCount += sentence.words.length;
      i++;
    }

    if (windowSentences.length > 0) {
      const first = windowSentences[0]!;
      const last = windowSentences[windowSentences.length - 1]!;

      windows.push({
        windowIndex: windows.length,
        sentences: windowSentences,
        startSentenceIndex: first.index,
        endSentenceIndex: last.index,
        startMs: first.startMs,
        endMs: last.endMs,
        totalWords: wordCount,
      });
    }

    if (i >= sentences.length) {
      break;
    }

    // Advance startIndex by skipping ~ (targetWords - overlapWords) words
    let overlapCount = 0;
    let nextStart = i - 1;
    while (nextStart > startIndex && overlapCount < overlapWords) {
      overlapCount += sentences[nextStart]!.words.length;
      nextStart--;
    }
    startIndex = Math.max(startIndex + 1, nextStart);
  }

  return windows;
}

