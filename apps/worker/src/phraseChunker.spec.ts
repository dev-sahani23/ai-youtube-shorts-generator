import { describe, it, expect } from "vitest";
import { chunkWordsIntoPhrases, type RawWordInput } from "./services/phraseChunker.js";

describe("PhraseChunker Table-Driven Tests", () => {
  it("should never leave a 1-word orphan unless followed by a long pause or terminal punctuation", () => {
    // 5 words with minimal pauses: "This is a great moment today"
    const words: RawWordInput[] = [
      { text: "This", startMs: 0, endMs: 200 },
      { text: "is", startMs: 250, endMs: 400 },
      { text: "a", startMs: 450, endMs: 550 },
      { text: "great", startMs: 600, endMs: 900 },
      { text: "moment", startMs: 950, endMs: 1400 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 3000, { maxWordsPerChunk: 4 });

    // Should not produce a chunk of length 4 followed by an orphan of length 1 with no trailing pause
    for (let i = 0; i < chunks.length - 1; i++) {
      expect(chunks[i]!.words.length).toBeGreaterThan(1);
    }
    // Verify no isolated single-word orphan in the list if the gap was small
    const chunkWordCounts = chunks.map((c) => c.words.length);
    expect(chunkWordCounts.some((count) => count === 1)).toBe(false);
  });

  it("should allow a single-word chunk if followed by a terminal pause or sentence end", () => {
    const words: RawWordInput[] = [
      { text: "Stop.", startMs: 100, endMs: 500 },
      { text: "Listen", startMs: 1200, endMs: 1600 },
      { text: "carefully", startMs: 1650, endMs: 2100 },
      { text: "now.", startMs: 2150, endMs: 2600 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 4000, { maxWordsPerChunk: 4 });
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]!.words.length).toBe(1);
    expect(chunks[0]!.words[0]!.text).toBe("Stop.");
  });

  it("should enforce <= maxWordsPerChunk (default 4 words)", () => {
    const words: RawWordInput[] = [
      { text: "One", startMs: 0, endMs: 200 },
      { text: "two", startMs: 220, endMs: 400 },
      { text: "three", startMs: 420, endMs: 600 },
      { text: "four", startMs: 620, endMs: 800 },
      { text: "five", startMs: 820, endMs: 1000 },
      { text: "six", startMs: 1020, endMs: 1200 },
      { text: "seven", startMs: 1220, endMs: 1400 },
      { text: "eight", startMs: 1420, endMs: 1600 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 5000, { maxWordsPerChunk: 4 });
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const chunk of chunks) {
      expect(chunk.words.length).toBeLessThanOrEqual(4);
    }
  });

  it("should enforce <= 2 lines per chunk and wrap lines at maxCharsPerLine", () => {
    const words: RawWordInput[] = [
      { text: "Supercalifragilistic", startMs: 0, endMs: 500 },
      { text: "expialidocious", startMs: 550, endMs: 1100 },
      { text: "magic", startMs: 1150, endMs: 1500 },
      { text: "word", startMs: 1550, endMs: 1900 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 3000, { maxCharsPerLine: 18 });
    for (const chunk of chunks) {
      expect(chunk.lines.length).toBeLessThanOrEqual(2);
      for (const line of chunk.lines) {
        expect(line.length).toBeGreaterThan(0);
      }
    }
  });

  it("should prioritize breaking at punctuation marks (. , ! ?)", () => {
    const words: RawWordInput[] = [
      { text: "First,", startMs: 0, endMs: 300 },
      { text: "do", startMs: 350, endMs: 500 },
      { text: "this.", startMs: 550, endMs: 900 },
      { text: "Then", startMs: 950, endMs: 1200 },
      { text: "wait?", startMs: 1250, endMs: 1600 },
      { text: "Yes!", startMs: 1650, endMs: 2000 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 3000, { maxWordsPerChunk: 4 });

    // The sentence "First, do this." should break after "this."
    const chunk0Joined = chunks[0]!.words.map((w) => w.text).join(" ");
    expect(chunk0Joined).toContain("this.");
  });

  it("should ensure minimum display duration (default 450ms)", () => {
    const words: RawWordInput[] = [
      { text: "Quick", startMs: 100, endMs: 200 },
      { text: "cut.", startMs: 210, endMs: 280 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 2000, { minDisplayMs: 450 });
    expect(chunks.length).toBe(1);
    const duration = chunks[0]!.endMs - chunks[0]!.startMs;
    expect(duration).toBeGreaterThanOrEqual(450);
  });

  it("should snap gaps smaller than 80ms to remove visual flicker", () => {
    const words: RawWordInput[] = [
      { text: "Hello", startMs: 0, endMs: 400 },
      { text: "world.", startMs: 410, endMs: 700 },
      { text: "Next", startMs: 850, endMs: 1200 },
      { text: "phrase.", startMs: 1210, endMs: 1600 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 3000, { minDisplayMs: 300 });
    expect(chunks.length).toBe(2);

    // If gap between chunk[0].endMs and chunk[1].startMs is < 80ms, it should snap
    const gap = chunks[1]!.startMs - chunks[0]!.endMs;
    expect(gap === 0 || gap >= 80).toBe(true);
  });

  it("should correctly handle Devanagari Unicode script with virama and purna viram (।)", () => {
    // Hindi: "नमस्ते दुनिया। यह एक परीक्षण है।"
    const words: RawWordInput[] = [
      { text: "नमस्ते", startMs: 0, endMs: 400 },
      { text: "दुनिया।", startMs: 450, endMs: 900 },
      { text: "यह", startMs: 1100, endMs: 1300 },
      { text: "एक", startMs: 1350, endMs: 1550 },
      { text: "परीक्षण", startMs: 1600, endMs: 2000 },
      { text: "है।", startMs: 2050, endMs: 2400 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 4000);
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    // First chunk should end with "दुनिया।"
    expect(chunks[0]!.words.map((w) => w.text).join(" ")).toContain("नमस्ते दुनिया।");
    // All characters should be preserved without corruption
    expect(chunks[0]!.lines[0]).toContain("नमस्ते");
  });

  it("should clean filler words when cleanFillers is true", () => {
    const words: RawWordInput[] = [
      { text: "Um", startMs: 0, endMs: 200 },
      { text: "this", startMs: 250, endMs: 500 },
      { text: "is", startMs: 550, endMs: 700 },
      { text: "uh", startMs: 750, endMs: 900 },
      { text: "awesome.", startMs: 950, endMs: 1400 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 3000, { cleanFillers: true });
    const allWords = chunks.flatMap((c) => c.words.map((w) => w.text.toLowerCase()));
    expect(allWords).not.toContain("um");
    expect(allWords).not.toContain("uh");
    expect(allWords).toContain("awesome.");
  });

  it("should mark emphasis on keywords from emphasisWords list, numbers, and superlatives", () => {
    const words: RawWordInput[] = [
      { text: "Gain", startMs: 0, endMs: 200 },
      { text: "1000", startMs: 250, endMs: 500 },
      { text: "insane", startMs: 550, endMs: 800 },
      { text: "followers", startMs: 850, endMs: 1200 },
    ];

    const chunks = chunkWordsIntoPhrases(words, 0, 2000, {
      emphasisWords: ["followers"],
    });

    const flatWords = chunks.flatMap((c) => c.words);
    const numWord = flatWords.find((w) => w.text === "1000");
    const superlativeWord = flatWords.find((w) => w.text === "insane");
    const keywordWord = flatWords.find((w) => w.text === "followers");

    expect(numWord?.emphasis).toBe(true);
    expect(superlativeWord?.emphasis).toBe(true);
    expect(keywordWord?.emphasis).toBe(true);
  });
});

