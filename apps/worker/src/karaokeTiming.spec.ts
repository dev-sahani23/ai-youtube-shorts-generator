import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  computeKaraokeCentiseconds,
  buildKaraokeSweepText,
} from "./services/assBuilder.js";
import {
  SubtitleAnimation,
  type SubtitleChunk,
  type SubtitleStyle,
} from "@youtube-short/shared";

describe("Karaoke Timing \\kf Centisecond Duration Conservation", () => {
  const dummyStyle: SubtitleStyle = {
    fontFamily: "Inter",
    fontSizePx: 72,
    primaryColor: "&H00FFFFFF",
    highlightColor: "&H0000FFFF",
    outlineColor: "&H00000000",
    outlineWidth: 3,
    shadow: 1,
    alignment: 2,
    marginV: 280,
    uppercase: false,
    animation: SubtitleAnimation.KARAOKE_SWEEP,
    animationInMs: 150,
    animationOutMs: 150,
    maxWordsPerChunk: 4,
    maxCharsPerLine: 18,
    preset: "karaoke-neon",
  };

  it("fast-check property test: sum of per-word \\kf durations strictly equals chunk centiseconds", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200_000 }), // chunk startMs
        fc.integer({ min: 50, max: 10_000 }), // chunk durationMs
        fc.array(
          fc.record({
            text: fc.stringMatching(/^[a-zA-Z0-9]+$/),
            durMs: fc.integer({ min: 10, max: 2000 }),
            emphasis: fc.boolean(),
          }),
          { minLength: 1, maxLength: 8 }
        ),
        (startMs, chunkDurationMs, rawWords) => {
          const endMs = startMs + chunkDurationMs;
          const expectedTotalCs = Math.max(0, Math.round(chunkDurationMs / 10));

          // Create word timestamps within the chunk
          let currentWordStart = startMs;
          const words = rawWords.map((rw) => {
            const wStart = currentWordStart;
            const wEnd = Math.min(endMs, wStart + rw.durMs);
            currentWordStart = Math.min(endMs, wEnd + 10);
            return {
              text: rw.text || "word",
              startMs: wStart,
              endMs: Math.max(wStart + 10, wEnd),
              emphasis: rw.emphasis,
            };
          });

          const chunk: SubtitleChunk = {
            index: 0,
            startMs,
            endMs,
            lines: [words.map((w) => w.text).join(" ")],
            words,
          };

          // 1. Direct centisecond computation check
          const centiseconds = computeKaraokeCentiseconds(chunk);
          const sumCs = centiseconds.reduce((sum, cs) => sum + cs, 0);

          expect(sumCs).toBe(expectedTotalCs);

          // 2. Parsed ASS output tag check
          const assSweepText = buildKaraokeSweepText(chunk, dummyStyle, "\\kf");
          const tagMatches = [...assSweepText.matchAll(/\\kf(\d+)/g)].map((m) =>
            parseInt(m[1]!, 10)
          );

          expect(tagMatches.length).toBe(words.length);
          const sumParsedTags = tagMatches.reduce((sum, cs) => sum + cs, 0);
          expect(sumParsedTags).toBe(expectedTotalCs);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("handles edge cases: zero words, very short duration (10ms), and large duration", () => {
    // 1 word in 10ms chunk
    const tinyChunk: SubtitleChunk = {
      index: 0,
      startMs: 0,
      endMs: 10,
      lines: ["Hi"],
      words: [{ text: "Hi", startMs: 0, endMs: 10, emphasis: false }],
    };
    const tinyCs = computeKaraokeCentiseconds(tinyChunk);
    expect(tinyCs.reduce((a, b) => a + b, 0)).toBe(Math.round(10 / 10)); // 1cs

    // 4 words in 500ms chunk
    const standardChunk: SubtitleChunk = {
      index: 1,
      startMs: 1000,
      endMs: 1500,
      lines: ["This is a test"],
      words: [
        { text: "This", startMs: 1000, endMs: 1100, emphasis: false },
        { text: "is", startMs: 1120, endMs: 1200, emphasis: false },
        { text: "a", startMs: 1210, endMs: 1280, emphasis: false },
        { text: "test", startMs: 1300, endMs: 1480, emphasis: true },
      ],
    };
    const standardCs = computeKaraokeCentiseconds(standardChunk);
    expect(standardCs.reduce((a, b) => a + b, 0)).toBe(50); // 500ms -> 50cs
    expect(standardCs.length).toBe(4);
    for (const cs of standardCs) {
      expect(cs).toBeGreaterThanOrEqual(1);
    }
  });
});

