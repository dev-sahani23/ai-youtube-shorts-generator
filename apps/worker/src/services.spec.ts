import { describe, it, expect } from "vitest";
import { SubtitleService } from "../src/services/subtitleService";
import { CenterCropStrategy } from "../src/services/ffmpegService";
import { encryptToken, decryptToken } from "../src/services/youtubeUploadService";

describe("SubtitleService Unit Tests", () => {
  const subtitleService = new SubtitleService();

  it("should format timestamps correctly for SRT", () => {
    expect(subtitleService.formatSrtTimestamp(0)).toBe("00:00:00,000");
    expect(subtitleService.formatSrtTimestamp(65.432)).toBe("00:01:05,432");
    expect(subtitleService.formatSrtTimestamp(3661.05)).toBe("01:01:01,050");
  });

  it("should format timestamps correctly for ASS", () => {
    expect(subtitleService.formatAssTimestamp(0)).toBe("0:00:00.00");
    expect(subtitleService.formatAssTimestamp(65.432)).toBe("0:01:05.43");
    expect(subtitleService.formatAssTimestamp(3661.05)).toBe("1:01:01.05");
  });

  it("should break lines intelligently without splitting words", () => {
    const text = "This is a viral subtitle that needs proper line breaks";
    const broken = subtitleService.breakIntoLines(text, 20, 2);
    const lines = broken.split("\n");
    expect(lines.length).toBeLessThanOrEqual(2);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(25);
    }
  });

  it("should generate valid SRT output with relative timestamps", () => {
    const segments = [
      { startTime: 10.0, endTime: 13.5, text: "First punchy line" },
      { startTime: 13.5, endTime: 16.0, text: "Second viral thought" },
    ];
    const srt = subtitleService.generateSrt(segments, 10.0);
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:03,500\nFirst punchy line");
    expect(srt).toContain("2\n00:00:03,500 --> 00:00:06,000\nSecond viral thought");
  });
});

describe("CenterCropStrategy Unit Tests", () => {
  const strategy = new CenterCropStrategy();

  it("should calculate correct center crop for 16:9 landscape to 9:16 vertical", () => {
    const crop = strategy.computeCropRegion({ width: 1920, height: 1080 }, 9 / 16);
    expect(crop.height).toBe(1080);
    expect(crop.width).toBe(607); // 1080 * 9 / 16
    expect(crop.y).toBe(0);
    expect(crop.x).toBe(Math.floor((1920 - 607) / 2));
  });
});

describe("Crypto Token Encryption Tests", () => {
  it("should encrypt and decrypt tokens accurately", () => {
    const testSecret = "test-secret-must-be-32-chars-long!";
    const originalToken = "ya29.a0AfH6SMDI_test_access_token_12345";

    const encrypted = encryptToken(originalToken, testSecret);
    expect(encrypted).not.toBe(originalToken);
    expect(encrypted.split(":").length).toBe(3); // iv:tag:data

    const decrypted = decryptToken(encrypted, testSecret);
    expect(decrypted).toBe(originalToken);
  });
});
