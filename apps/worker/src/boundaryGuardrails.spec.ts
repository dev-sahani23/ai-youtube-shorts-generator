import { describe, it, expect } from "vitest";
import {
  endsWithIncompleteClause,
  applyGuardrailsAndSnap,
  type CandidateWindowDraft,
} from "./services/boundaryGuardrails.js";
import type { SentenceUnit } from "./services/sentenceSegmenter.js";

describe("Boundary Snapping & Guardrails Unit Tests", () => {
  const dummyScores = {
    hookStrength: 8,
    retentionPotential: 8,
    completeness: 8,
    standaloneContext: 7,
    curiositySurprise: 8,
    informationDensity: 7,
    entertainmentValue: 8,
    emotionalImpact: 7,
    clarity: 8,
  };

  describe("Incomplete Thought & Dangling Conjunction Detection", () => {
    it("should reject sentences ending in conjunctions or dangling punctuation", () => {
      const incompleteSentences: SentenceUnit[] = [
        { index: 0, text: "And then we went and", startMs: 0, endMs: 1000, durationMs: 1000, wordCount: 5, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 1, text: "This is crucial but", startMs: 1000, endMs: 2000, durationMs: 1000, wordCount: 4, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 2, text: "He was talking so", startMs: 2000, endMs: 3000, durationMs: 1000, wordCount: 4, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 3, text: "We failed because", startMs: 3000, endMs: 4000, durationMs: 1000, wordCount: 3, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 4, text: "Wait, look at this...", startMs: 4000, endMs: 5000, durationMs: 1000, wordCount: 4, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
      ];

      for (const sentence of incompleteSentences) {
        expect(endsWithIncompleteClause(sentence)).toBe(true);
      }
    });

    it("should accept sentences ending with terminal punctuation and complete thoughts", () => {
      const completeSentences: SentenceUnit[] = [
        { index: 0, text: "This is how you master TypeScript.", startMs: 0, endMs: 1000, durationMs: 1000, wordCount: 6, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 1, text: "The results speak for themselves!", startMs: 1000, endMs: 2000, durationMs: 1000, wordCount: 5, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 2, text: "Why does this happen?", startMs: 2000, endMs: 3000, durationMs: 1000, wordCount: 4, speakingRateWpm: 150, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
      ];

      for (const sentence of completeSentences) {
        expect(endsWithIncompleteClause(sentence)).toBe(false);
      }
    });
  });

  describe("Duration Guardrails: Extension and Tightening", () => {
    // 5 sentences, each 3 seconds long: total 15 seconds
    const sentences: SentenceUnit[] = [
      { index: 0, text: "Here is the hook of the century.", startMs: 0, endMs: 3000, durationMs: 3000, wordCount: 7, speakingRateWpm: 140, pauseBeforeMs: 0, pauseAfterMs: 200, words: [] },
      { index: 1, text: "Second line explaining the setup.", startMs: 3200, endMs: 6200, durationMs: 3000, wordCount: 5, speakingRateWpm: 140, pauseBeforeMs: 200, pauseAfterMs: 200, words: [] },
      { index: 2, text: "Third line building excitement.", startMs: 6400, endMs: 9400, durationMs: 3000, wordCount: 4, speakingRateWpm: 140, pauseBeforeMs: 200, pauseAfterMs: 200, words: [] },
      { index: 3, text: "Fourth line bringing the climax.", startMs: 9600, endMs: 12600, durationMs: 3000, wordCount: 5, speakingRateWpm: 140, pauseBeforeMs: 200, pauseAfterMs: 200, words: [] },
      { index: 4, text: "Final resolution and payoff.", startMs: 12800, endMs: 15800, durationMs: 3000, wordCount: 4, speakingRateWpm: 140, pauseBeforeMs: 200, pauseAfterMs: 0, words: [] },
    ];

    it("should extend a candidate if initial duration is below MIN_SHORT_MS", () => {
      // Draft picks only sentences 0 to 1 (approx 6.5s < MIN_SHORT_MS of 12s)
      const shortDraft: CandidateWindowDraft = {
        startSentenceIndex: 0,
        endSentenceIndex: 1,
        hookText: "Here is the hook",
        topicSummary: "Topic",
        selectionReason: "Reason",
        completenessScore: 0.85,
        predictedRetention: 0.8,
        scores: dummyScores,
        emphasisWords: [],
      };

      const result = applyGuardrailsAndSnap([shortDraft], sentences, 20_000, {
        MIN_SHORT_MS: 12_000,
        MAX_SHORT_MS: 60_000,
        MIN_COMPLETENESS: 0.6,
        LEAD_IN_MS: 150,
        TAIL_OUT_MS: 350,
        SNAP_TOLERANCE_MS: 300,
        PAUSE_SPLIT_MS: 750,
        TOP_K: 5,
        RANKING_WEIGHTS: {
          hookStrength: 0.2,
          retentionPotential: 0.2,
          completeness: 0.2,
          standaloneContext: 0.1,
          curiositySurprise: 0.05,
          informationDensity: 0.05,
          entertainmentValue: 0.1,
          emotionalImpact: 0.05,
          clarity: 0.05,
        },
      });

      expect(result.length).toBe(1);
      // It should have extended forward to meet >= 12,000ms
      expect(result[0]!.durationMs).toBeGreaterThanOrEqual(12_000);
    });

    it("should tighten a candidate if initial duration exceeds MAX_SHORT_MS", () => {
      // Create 30 sentences spanning 90 seconds
      const longSentences: SentenceUnit[] = Array.from({ length: 30 }, (_, i) => ({
        index: i,
        text: `Complete sentence number ${i + 1}.`,
        startMs: i * 3000,
        endMs: (i + 1) * 3000 - 200,
        durationMs: 2800,
        wordCount: 4,
        speakingRateWpm: 140,
        pauseBeforeMs: 200,
        pauseAfterMs: 200,
        words: [],
      }));

      const longDraft: CandidateWindowDraft = {
        startSentenceIndex: 0,
        endSentenceIndex: 25, // 0 to 75 seconds > 60s
        hookText: "Long candidate hook",
        topicSummary: "Long topic",
        selectionReason: "Testing max duration",
        completenessScore: 0.9,
        predictedRetention: 0.8,
        scores: dummyScores,
        emphasisWords: [],
      };

      const result = applyGuardrailsAndSnap([longDraft], longSentences, 100_000, {
        MIN_SHORT_MS: 12_000,
        MAX_SHORT_MS: 30_000, // 30s limit for test
        MIN_COMPLETENESS: 0.6,
        LEAD_IN_MS: 150,
        TAIL_OUT_MS: 350,
        SNAP_TOLERANCE_MS: 300,
        PAUSE_SPLIT_MS: 750,
        TOP_K: 5,
        RANKING_WEIGHTS: {
          hookStrength: 0.2,
          retentionPotential: 0.2,
          completeness: 0.2,
          standaloneContext: 0.1,
          curiositySurprise: 0.05,
          informationDensity: 0.05,
          entertainmentValue: 0.1,
          emotionalImpact: 0.05,
          clarity: 0.05,
        },
      });

      expect(result.length).toBe(1);
      expect(result[0]!.durationMs).toBeLessThanOrEqual(30_000);
      expect(result[0]!.durationMs).toBeGreaterThanOrEqual(12_000);
    });
  });

  describe("Greedy Non-Max Suppression (Overlap Resolution)", () => {
    it("should discard candidate overlapping higher-ranked candidate by > 30%", () => {
      const sentences: SentenceUnit[] = Array.from({ length: 10 }, (_, i) => ({
        index: i,
        text: `Sentence ${i + 1} resolves nicely.`,
        startMs: i * 3000,
        endMs: (i + 1) * 3000 - 200,
        durationMs: 2800,
        wordCount: 4,
        speakingRateWpm: 140,
        pauseBeforeMs: 200,
        pauseAfterMs: 200,
        words: [],
      }));

      // Candidate A: 0-15s, high score
      const candidateA: CandidateWindowDraft = {
        startSentenceIndex: 0,
        endSentenceIndex: 4,
        hookText: "Winner candidate",
        topicSummary: "High score",
        selectionReason: "Top pick",
        completenessScore: 0.95,
        predictedRetention: 0.9,
        scores: { ...dummyScores, hookStrength: 10, retentionPotential: 10 },
        emphasisWords: [],
      };

      // Candidate B: 1-5 (3-18s) -> overlaps Candidate A by ~12 seconds (> 80% overlap)
      const candidateB: CandidateWindowDraft = {
        startSentenceIndex: 1,
        endSentenceIndex: 5,
        hookText: "Overlapping candidate",
        topicSummary: "Should be suppressed",
        selectionReason: "Overlaps",
        completenessScore: 0.7,
        predictedRetention: 0.6,
        scores: { ...dummyScores, hookStrength: 6, retentionPotential: 6 },
        emphasisWords: [],
      };

      const result = applyGuardrailsAndSnap([candidateA, candidateB], sentences, 30_000);

      // Only candidate A should remain because B overlaps > 30%
      expect(result.length).toBe(1);
      expect(result[0]!.hookText).toBe("Winner candidate");
    });
  });

  describe("Completeness Score Filtering", () => {
    it("should reject candidates with completenessScore below MIN_COMPLETENESS", () => {
      const sentences: SentenceUnit[] = [
        { index: 0, text: "First sentence here.", startMs: 0, endMs: 4000, durationMs: 4000, wordCount: 3, speakingRateWpm: 140, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 1, text: "Second sentence here.", startMs: 4000, endMs: 8000, durationMs: 4000, wordCount: 3, speakingRateWpm: 140, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
        { index: 2, text: "Third sentence resolves.", startMs: 8000, endMs: 14000, durationMs: 6000, wordCount: 3, speakingRateWpm: 140, pauseBeforeMs: 0, pauseAfterMs: 0, words: [] },
      ];

      const lowCompletenessDraft: CandidateWindowDraft = {
        startSentenceIndex: 0,
        endSentenceIndex: 2,
        hookText: "Incomplete cliffhanger without payoff",
        topicSummary: "Unresolved",
        selectionReason: "No payoff",
        completenessScore: 0.45, // < 0.6
        predictedRetention: 0.7,
        scores: dummyScores,
        emphasisWords: [],
      };

      const result = applyGuardrailsAndSnap([lowCompletenessDraft], sentences, 20_000);
      expect(result.length).toBe(0);
    });
  });
});
