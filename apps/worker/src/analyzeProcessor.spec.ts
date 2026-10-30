import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import { GroqService } from "./services/groqService.js";
import { generateDeterministicFallback } from "./processors/analyzeProcessor.js";
import type { SentenceUnit } from "./services/sentenceSegmenter.js";

describe("Analyze Pipeline & Groq Integration Unit Tests", () => {
  let groqService: GroqService;

  beforeEach(() => {
    groqService = new GroqService();
  });

  describe("Structured LLM JSON retry and error recovery", () => {
    it("should retry on invalid JSON and succeed on corrected second attempt", async () => {
      const mockSchema = z.object({
        message: z.string(),
        count: z.number(),
      });

      let callCount = 0;
      // Mock the internal Groq chat completions
      vi.spyOn((groqService as any).client.chat.completions, "create").mockImplementation(
        async () => {
          callCount++;
          if (callCount === 1) {
            // First attempt: invalid broken JSON
            return {
              choices: [{ message: { content: "INVALID_JSON_NOT_AN_OBJECT" } }],
            } as any;
          }
          // Second attempt: valid JSON adhering to schema
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify({ message: "Hello viral world", count: 42 }),
                },
              },
            ],
          } as any;
        }
      );

      // Disable mock mode for testing real retry loop
      (groqService as any).isMockMode = false;

      const result = await groqService.callStructuredLlm(
        "Generate test payload",
        mockSchema,
        2
      );

      expect(callCount).toBe(2);
      expect(result.message).toBe("Hello viral world");
      expect(result.count).toBe(42);
    });

    it("should fail gracefully after exceeding maxRetries", async () => {
      const mockSchema = z.object({ value: z.string() });

      vi.spyOn((groqService as any).client.chat.completions, "create").mockResolvedValue({
        choices: [{ message: { content: "{ badJson: true " } }],
      } as any);

      (groqService as any).isMockMode = false;

      await expect(
        groqService.callStructuredLlm("Generate invalid", mockSchema, 1)
      ).rejects.toThrow(/LLM Structured output failed after 1 retries/);
    });
  });

  describe("Hallucinated Sentence Indices Rejection", () => {
    it("should reject out-of-range sentence indices from the model", () => {
      const sentenceCount = 5;

      const candidatesFromModel = [
        { startSentenceIndex: 0, endSentenceIndex: 2, valid: true },
        { startSentenceIndex: -1, endSentenceIndex: 3, valid: false }, // Negative index
        { startSentenceIndex: 1, endSentenceIndex: 10, valid: false }, // Exceeds sentenceCount
        { startSentenceIndex: 4, endSentenceIndex: 2, valid: false }, // end < start
        { startSentenceIndex: 3, endSentenceIndex: 4, valid: true },
      ];

      const filtered = candidatesFromModel.filter(
        (c) =>
          c.startSentenceIndex >= 0 &&
          c.endSentenceIndex < sentenceCount &&
          c.endSentenceIndex >= c.startSentenceIndex
      );

      expect(filtered.length).toBe(2);
      expect(filtered[0]?.startSentenceIndex).toBe(0);
      expect(filtered[1]?.startSentenceIndex).toBe(3);
    });
  });

  describe("Deterministic Fallback Candidate Generation", () => {
    it("should generate a valid compliant candidate when all LLM candidates fail", () => {
      const sentences: SentenceUnit[] = [
        { index: 0, text: "Welcome to this incredible masterclass.", startMs: 0, endMs: 4000, durationMs: 4000, wordCount: 5, speakingRateWpm: 120, pauseBeforeMs: 0, pauseAfterMs: 300, words: [] },
        { index: 1, text: "We are covering the top 5 secrets today.", startMs: 4300, endMs: 8300, durationMs: 4000, wordCount: 8, speakingRateWpm: 120, pauseBeforeMs: 300, pauseAfterMs: 300, words: [] },
        { index: 2, text: "Secret number one will change how you code forever.", startMs: 8600, endMs: 14600, durationMs: 6000, wordCount: 9, speakingRateWpm: 120, pauseBeforeMs: 300, pauseAfterMs: 500, words: [] },
      ];

      const fallback = generateDeterministicFallback(sentences, 15000);

      expect(fallback).toBeDefined();
      expect(fallback.durationMs).toBeGreaterThanOrEqual(12000);
      expect(fallback.hookText).toBe("Welcome to this incredible masterclass.");
      expect(fallback.selectionReason).toContain("Deterministic fallback");
      expect(fallback.completenessScore).toBeGreaterThanOrEqual(0.8);
      expect(fallback.emphasisWords.length).toBeGreaterThan(0);
    });
  });
});

