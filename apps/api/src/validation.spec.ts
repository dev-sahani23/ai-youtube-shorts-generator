import { describe, it, expect } from "vitest";
import {
  YouTubeUrlRegex,
  SubmitSourceVideoRequestSchema,
  isLegalProcessingTransition,
  ProcessingStatus,
} from "@youtube-short/shared";

describe("Shared Zod Validation & State Transitions", () => {
  it("should validate standard YouTube URLs correctly", () => {
    expect(YouTubeUrlRegex.test("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(true);
    expect(YouTubeUrlRegex.test("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(YouTubeUrlRegex.test("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBe(true);
    // Invalid URLs
    expect(YouTubeUrlRegex.test("https://malicious-site.com/watch?v=dQw4w9WgXcQ")).toBe(false);
    expect(YouTubeUrlRegex.test("javascript:alert(1)")).toBe(false);
  });

  it("should enforce ownership confirmation on source video submission", () => {
    const valid = SubmitSourceVideoRequestSchema.safeParse({
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      ownershipConfirmed: true,
    });
    expect(valid.success).toBe(true);

    const missingConsent = SubmitSourceVideoRequestSchema.safeParse({
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      ownershipConfirmed: false,
    });
    expect(missingConsent.success).toBe(false);
  });

  it("should validate legal state machine transitions", () => {
    expect(isLegalProcessingTransition(ProcessingStatus.QUEUED, ProcessingStatus.DOWNLOADING)).toBe(true);
    expect(isLegalProcessingTransition(ProcessingStatus.DOWNLOADING, ProcessingStatus.EXTRACTING_AUDIO)).toBe(true);
    expect(isLegalProcessingTransition(ProcessingStatus.QUEUED, ProcessingStatus.PUBLISHED)).toBe(false);
  });
});
