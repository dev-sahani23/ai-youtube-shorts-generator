import { describe, it, expect } from "vitest";
import {
  parseSilenceDetectOutput,
  computeKeptSegments,
  remapTimeline,
  type SpeechSegment,
  type DetectedSilence,
} from "./services/timelineRemapper.js";
import type { SubtitleChunk } from "@youtube-short/shared";

describe("Timeline Remapper & Silence Trimming Unit Tests", () => {
  describe("parseSilenceDetectOutput", () => {
    it("should parse FFmpeg stderr silencedetect log lines accurately", () => {
      const ffmpegStderr = `
[silencedetect @ 000001] silence_start: 3.456
[silencedetect @ 000001] silence_end: 6.789 | silence_duration: 3.333
[silencedetect @ 000001] silence_start: 12.100
[silencedetect @ 000001] silence_end: 14.500 | silence_duration: 2.400
      `;

      const silences = parseSilenceDetectOutput(ffmpegStderr);
      expect(silences.length).toBe(2);
      expect(silences[0]!.startMs).toBe(3456);
      expect(silences[0]!.endMs).toBe(6789);
      expect(silences[0]!.durationMs).toBe(3333);

      expect(silences[1]!.startMs).toBe(12100);
      expect(silences[1]!.endMs).toBe(14500);
      expect(silences[1]!.durationMs).toBe(2400);
    });
  });

  describe("computeKeptSegments", () => {
    it("should preserve breath pad (150ms) around speech and compute kept offsets", () => {
      // 10s clip (0 to 10000ms). Silence detected at 3000ms to 6000ms (3s silence).
      const silences: DetectedSilence[] = [
        { startMs: 3000, endMs: 6000, durationMs: 3000 },
      ];

      const kept = computeKeptSegments(0, 10000, silences, 150);
      expect(kept.length).toBe(2);

      // First kept segment: 0 to 3150ms (3000 + 150ms breath pad)
      expect(kept[0]!.startMs).toBe(0);
      expect(kept[0]!.endMs).toBe(3150);
      expect(kept[0]!.outputOffsetMs).toBe(0);
      expect(kept[0]!.durationMs).toBe(3150);

      // Second kept segment: 5850ms (6000 - 150ms breath pad) to 10000ms
      expect(kept[1]!.startMs).toBe(5850);
      expect(kept[1]!.endMs).toBe(10000);
      expect(kept[1]!.outputOffsetMs).toBe(3150);
      expect(kept[1]!.durationMs).toBe(4150);
    });
  });

  describe("remapTimeline: Silence Trimming Case", () => {
    it("should keep speech chunks in sync after trimming silence", () => {
      // 2 speech segments:
      // Segment 1: [0, 3000] -> output [0, 3000]
      // Segment 2: [6000, 10000] -> output [3000, 7000] (3000ms silence cut)
      const keptSegments: SpeechSegment[] = [
        { startMs: 0, endMs: 3000, outputOffsetMs: 0, durationMs: 3000 },
        { startMs: 6000, endMs: 10000, outputOffsetMs: 3000, durationMs: 4000 },
      ];

      const originalChunks: SubtitleChunk[] = [
        {
          index: 0,
          startMs: 500,
          endMs: 2500,
          lines: ["First speech part"],
          words: [
            { text: "First", startMs: 500, endMs: 1200, emphasis: false },
            { text: "speech", startMs: 1300, endMs: 1900, emphasis: false },
            { text: "part", startMs: 2000, endMs: 2500, emphasis: true },
          ],
        },
        {
          index: 1,
          startMs: 6500,
          endMs: 9000,
          lines: ["Second speech part"],
          words: [
            { text: "Second", startMs: 6500, endMs: 7200, emphasis: false },
            { text: "speech", startMs: 7300, endMs: 8100, emphasis: false },
            { text: "part", startMs: 8200, endMs: 9000, emphasis: true },
          ],
        },
      ];

      const remapped = remapTimeline(originalChunks, keptSegments);
      expect(remapped.length).toBe(2);

      // Chunk 0 is in Segment 1: timings remain unaltered
      expect(remapped[0]!.startMs).toBe(500);
      expect(remapped[0]!.endMs).toBe(2500);
      expect(remapped[0]!.words[0]!.startMs).toBe(500);
      expect(remapped[0]!.words[2]!.endMs).toBe(2500);

      // Chunk 1 is in Segment 2 (was 6500ms on old timeline; 6500 - 6000 = +500ms in seg 2 => 3000 + 500 = 3500ms)
      expect(remapped[1]!.startMs).toBe(3500);
      expect(remapped[1]!.endMs).toBe(6000); // 9000 - 6000 = +3000ms => 3000 + 3000 = 6000ms
      expect(remapped[1]!.words[0]!.startMs).toBe(3500);
      expect(remapped[1]!.words[2]!.endMs).toBe(6000);
    });
  });

  describe("remapTimeline: Multi-Segment Highlight Stitch Case", () => {
    it("should re-align non-adjacent stitched video segments seamlessly", () => {
      // 2 non-adjacent stitched clips from a long video:
      // Part 1: [10000, 15000] -> output [0, 5000]
      // Part 2: [40000, 48000] -> output [5000, 13000]
      const stitchedSegments: SpeechSegment[] = [
        { startMs: 10000, endMs: 15000, outputOffsetMs: 0, durationMs: 5000 },
        { startMs: 40000, endMs: 48000, outputOffsetMs: 5000, durationMs: 8000 },
      ];

      const chunks: SubtitleChunk[] = [
        {
          index: 0,
          startMs: 10200,
          endMs: 14500,
          lines: ["Clip one hook"],
          words: [
            { text: "Clip", startMs: 10200, endMs: 11000, emphasis: false },
            { text: "one", startMs: 11100, endMs: 12000, emphasis: false },
            { text: "hook", startMs: 12100, endMs: 14500, emphasis: true },
          ],
        },
        {
          index: 1,
          startMs: 41000,
          endMs: 46000,
          lines: ["Clip two payoff"],
          words: [
            { text: "Clip", startMs: 41000, endMs: 42000, emphasis: false },
            { text: "two", startMs: 42100, endMs: 43500, emphasis: false },
            { text: "payoff", startMs: 43600, endMs: 46000, emphasis: true },
          ],
        },
      ];

      const remapped = remapTimeline(chunks, stitchedSegments);
      expect(remapped.length).toBe(2);

      // Part 1: 10200 -> 200ms; 14500 -> 4500ms
      expect(remapped[0]!.startMs).toBe(200);
      expect(remapped[0]!.endMs).toBe(4500);

      // Part 2: 41000 -> 41000 - 40000 + 5000 = 6000ms; 46000 -> 46000 - 40000 + 5000 = 11000ms
      expect(remapped[1]!.startMs).toBe(6000);
      expect(remapped[1]!.endMs).toBe(11000);
      expect(remapped[1]!.words[0]!.startMs).toBe(6000);
      expect(remapped[1]!.words[2]!.endMs).toBe(11000);
    });
  });
});
