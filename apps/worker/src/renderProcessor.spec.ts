import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import path from "path";
import { FfmpegService } from "./services/ffmpegService.js";
import { ShortTransition } from "@youtube-short/shared";
import { executeProcess } from "./lib/processExec.js";

describe("Render Integration Tests (FFmpeg Synthesis & Post-Render Verification)", () => {
  const ffmpegService = new FfmpegService();
  const testDir = path.resolve(process.cwd(), "storage/test-render");
  const synthSourcePath = path.join(testDir, "synth_10s.mp4");

  let ffmpegAvailable = false;

  beforeAll(async () => {
    try {
      await executeProcess("ffmpeg", ["-version"]);
      await executeProcess("ffprobe", ["-version"]);
      ffmpegAvailable = true;
    } catch {
      ffmpegAvailable = false;
    }

    if (ffmpegAvailable) {
      if (!fs.existsSync(testDir)) {
        fs.mkdirSync(testDir, { recursive: true });
      }

      // Synthesize a 10s 1920x1080 video with sine audio
      const synthArgs = [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc=duration=10:size=1920x1080:rate=30",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=1000:duration=10",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        synthSourcePath,
      ];

      await executeProcess("ffmpeg", synthArgs);
    }
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      try {
        fs.rmSync(testDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failure
      }
    }
  });

  it("should render vertical 9:16 clip with FADE transition and verify ffprobe duration and resolution", async () => {
    if (!ffmpegAvailable) {
      console.warn("Skipping FFmpeg test: ffmpeg/ffprobe binary not available");
      return;
    }

    const shortId = `test-fade-${Date.now()}`;
    const result = await ffmpegService.renderVerticalClip({
      sourceVideoPath: synthSourcePath,
      generatedShortId: shortId,
      startTime: 1.0,
      duration: 4.0, // 4 seconds (4000ms)
      transition: ShortTransition.FADE,
      cropMode: "center",
    });

    expect(fs.existsSync(result.absolutePath)).toBe(true);

    const probe = await ffmpegService.validateRenderedShort(result.absolutePath, 4000);
    expect(probe.width).toBe(1080);
    expect(probe.height).toBe(1920);
    expect(probe.hasVideo).toBe(true);
    expect(probe.hasAudio).toBe(true);
    expect(Math.abs(probe.durationMs - 4000)).toBeLessThanOrEqual(150);

    // Clean up rendered file
    if (fs.existsSync(result.absolutePath)) {
      fs.unlinkSync(result.absolutePath);
    }
  });

  it("should render vertical 9:16 clip with ZOOM_PUNCH transition and verify output dimensions", async () => {
    if (!ffmpegAvailable) {
      console.warn("Skipping FFmpeg test: ffmpeg/ffprobe binary not available");
      return;
    }

    const shortId = `test-zoom-${Date.now()}`;
    const result = await ffmpegService.renderVerticalClip({
      sourceVideoPath: synthSourcePath,
      generatedShortId: shortId,
      startTime: 2.0,
      duration: 3.5, // 3.5 seconds (3500ms)
      transition: ShortTransition.ZOOM_PUNCH,
      cropMode: "center",
    });

    expect(fs.existsSync(result.absolutePath)).toBe(true);

    const probe = await ffmpegService.validateRenderedShort(result.absolutePath, 3500);
    expect(probe.width).toBe(1080);
    expect(probe.height).toBe(1920);
    expect(probe.hasVideo).toBe(true);
    expect(probe.hasAudio).toBe(true);
    expect(Math.abs(probe.durationMs - 3500)).toBeLessThanOrEqual(150);

    // Clean up rendered file
    if (fs.existsSync(result.absolutePath)) {
      fs.unlinkSync(result.absolutePath);
    }
  });
});

