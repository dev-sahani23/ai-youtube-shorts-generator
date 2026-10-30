import type { SubtitleChunk, SubtitleWord } from "@youtube-short/shared";

export interface SpeechSegment {
  readonly startMs: number;
  readonly endMs: number;
  readonly outputOffsetMs: number;
  readonly durationMs: number;
}

export interface DetectedSilence {
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
}

/**
 * Parses stderr output from FFmpeg `silencedetect=noise=-35dB:d=0.45`
 */
export function parseSilenceDetectOutput(stderr: string): DetectedSilence[] {
  const silences: DetectedSilence[] = [];
  const lines = stderr.split("\n");

  let currentStartMs: number | null = null;

  for (const line of lines) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch && startMatch[1]) {
      currentStartMs = Math.round(parseFloat(startMatch[1]) * 1000);
    }

    const endMatch = line.match(/silence_end:\s*([0-9.]+)/);
    if (endMatch && endMatch[1] && currentStartMs !== null) {
      const endMs = Math.round(parseFloat(endMatch[1]) * 1000);
      silences.push({
        startMs: currentStartMs,
        endMs,
        durationMs: Math.max(0, endMs - currentStartMs),
      });
      currentStartMs = null;
    }
  }

  return silences;
}

/**
 * Computes audible speech segments to keep, preserving a natural 150ms breath pad around speech.
 */
export function computeKeptSegments(
  clipStartMs: number,
  clipEndMs: number,
  detectedSilences: readonly DetectedSilence[],
  breathPadMs = 150
): SpeechSegment[] {
  const totalClipDur = clipEndMs - clipStartMs;
  if (detectedSilences.length === 0) {
    return [
      {
        startMs: 0,
        endMs: totalClipDur,
        outputOffsetMs: 0,
        durationMs: totalClipDur,
      },
    ];
  }

  // Convert silences to relative coordinates [0, totalClipDur]
  const relSilences = detectedSilences
    .map((s) => ({
      startMs: Math.max(0, s.startMs - clipStartMs + breathPadMs),
      endMs: Math.min(totalClipDur, s.endMs - clipStartMs - breathPadMs),
    }))
    .filter((s) => s.endMs > s.startMs); // Only keep silences that are still wider than padding

  const kept: SpeechSegment[] = [];
  let currentPos = 0;
  let cumulativeOutput = 0;

  for (const silence of relSilences) {
    if (silence.startMs > currentPos) {
      const dur = silence.startMs - currentPos;
      kept.push({
        startMs: currentPos,
        endMs: silence.startMs,
        outputOffsetMs: cumulativeOutput,
        durationMs: dur,
      });
      cumulativeOutput += dur;
    }
    currentPos = Math.max(currentPos, silence.endMs);
  }

  if (currentPos < totalClipDur) {
    const dur = totalClipDur - currentPos;
    kept.push({
      startMs: currentPos,
      endMs: totalClipDur,
      outputOffsetMs: cumulativeOutput,
      durationMs: dur,
    });
  }

  return kept;
}

/**
 * Maps a single timestamp `tMs` on original timeline to the remapped output timeline.
 */
export function mapTimestampToNewTimeline(
  tMs: number,
  segments: readonly SpeechSegment[]
): number {
  if (segments.length === 0) return tMs;
  if (tMs <= segments[0]!.startMs) return 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;

    if (tMs >= seg.startMs && tMs <= seg.endMs) {
      // Within this kept segment
      return seg.outputOffsetMs + (tMs - seg.startMs);
    }

    // Between segment i and segment i+1 (in a trimmed silence gap)
    if (i < segments.length - 1) {
      const nextSeg = segments[i + 1]!;
      if (tMs > seg.endMs && tMs < nextSeg.startMs) {
        // Clamp to boundary transition point
        return seg.outputOffsetMs + seg.durationMs;
      }
    }
  }

  // Beyond last segment
  const lastSeg = segments[segments.length - 1]!;
  return lastSeg.outputOffsetMs + lastSeg.durationMs;
}

/**
 * Re-maps subtitle chunks and word timestamps from original timeline onto compressed/stitched timeline.
 */
export function remapTimeline(
  chunks: readonly SubtitleChunk[],
  keptSegments: readonly SpeechSegment[]
): SubtitleChunk[] {
  if (keptSegments.length === 0) {
    return [...chunks];
  }

  const remappedChunks: SubtitleChunk[] = [];

  for (const chunk of chunks) {
    const newStartMs = mapTimestampToNewTimeline(chunk.startMs, keptSegments);
    const newEndMs = Math.max(newStartMs + 200, mapTimestampToNewTimeline(chunk.endMs, keptSegments));

    const remappedWords: SubtitleWord[] = chunk.words.map((w) => {
      const wStart = mapTimestampToNewTimeline(w.startMs, keptSegments);
      const wEnd = Math.max(wStart + 20, mapTimestampToNewTimeline(w.endMs, keptSegments));
      return {
        text: w.text,
        startMs: wStart,
        endMs: wEnd,
        emphasis: w.emphasis,
      };
    });

    remappedChunks.push({
      index: chunk.index,
      startMs: newStartMs,
      endMs: newEndMs,
      lines: chunk.lines,
      words: remappedWords,
    });
  }

  // Remove overlaps and snap close gaps
  for (let i = 0; i < remappedChunks.length - 1; i++) {
    const curr = remappedChunks[i]!;
    const next = remappedChunks[i + 1]!;
    if (curr.endMs > next.startMs) {
      curr.endMs = next.startMs;
    } else if (next.startMs - curr.endMs < 80) {
      curr.endMs = next.startMs;
    }
  }

  return remappedChunks;
}

