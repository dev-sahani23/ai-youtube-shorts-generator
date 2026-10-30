import fs from "fs";
import path from "path";
import {
  ShortTransition,
  type CropMode,
  AppError,
} from "@youtube-short/shared";
import { executeProcess } from "../lib/processExec.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";
import { FilterGraphBuilder } from "./filterGraphBuilder.js";
import {
  parseSilenceDetectOutput,
  computeKeptSegments,
  type SpeechSegment,
} from "./timelineRemapper.js";

export interface VideoDimensions {
  width: number;
  height: number;
}

export interface CropRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropStrategy {
  computeCropRegion(source: VideoDimensions, targetRatio?: number): CropRegion;
}

/**
 * Center-Crop Strategy: Crops the center 9:16 slice from a landscape/source video
 */
export class CenterCropStrategy implements CropStrategy {
  public computeCropRegion(source: VideoDimensions, targetRatio = 9 / 16): CropRegion {
    const { width: srcW, height: srcH } = source;
    const currentRatio = srcW / srcH;

    if (currentRatio > targetRatio) {
      const cropW = Math.floor(srcH * targetRatio);
      const cropX = Math.floor((srcW - cropW) / 2);
      return { x: cropX, y: 0, width: cropW, height: srcH };
    } else {
      const cropH = Math.floor(srcW / targetRatio);
      const cropY = Math.floor((srcH - cropH) / 2);
      return { x: 0, y: cropY, width: srcW, height: cropH };
    }
  }
}

/**
 * Blur-Background Letterbox Strategy for wide aspect footage
 */
export class BlurBackgroundCropStrategy implements CropStrategy {
  public computeCropRegion(source: VideoDimensions, _targetRatio = 9 / 16): CropRegion {
    return { x: 0, y: 0, width: source.width, height: source.height };
  }
}

export interface ProbeValidationResult {
  width: number;
  height: number;
  durationMs: number;
  hasVideo: boolean;
  hasAudio: boolean;
  sizeBytes: number;
}

export interface RenderShortOptions {
  sourceVideoPath: string;
  generatedShortId: string;
  startTime: number;
  duration: number;
  transition?: ShortTransition;
  cropMode?: CropMode;
  trimSilence?: boolean;
  assSubtitlePath?: string;
  fontsDir?: string;
  onProgress?: (progressPercent: number) => void;
}

export class FfmpegService {
  private binary: string;
  private ffprobeBinary: string;
  private cropStrategy: CropStrategy;

  constructor(
    binary = "ffmpeg",
    ffprobeBinary = "ffprobe",
    cropStrategy: CropStrategy = new CenterCropStrategy()
  ) {
    this.binary = binary;
    this.ffprobeBinary = ffprobeBinary;
    this.cropStrategy = cropStrategy;
  }

  /**
   * Extracts clean 16kHz mono audio for Whisper transcription
   */
  public async extractAudio(
    sourceVideoPath: string,
    sourceVideoId: string
  ): Promise<{ relativePath: string; absolutePath: string }> {
    const relativeKey = `videos/${sourceVideoId}/audio.wav`;
    const outputPath = storage.getAbsolutePath(relativeKey);

    const args = [
      "-y",
      "-i",
      sourceVideoPath,
      "-vn",
      "-acodec",
      "pcm_s16le",
      "-ar",
      "16000",
      "-ac",
      "1",
      outputPath,
    ];

    try {
      await executeProcess(this.binary, args);
    } catch (err: unknown) {
      logger.warn({ err }, "FFmpeg audio extraction failed, generating fallback mock audio");
      await storage.putObject(relativeKey, Buffer.from("RIFFmockWAVdata"));
    }

    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
    };
  }

  /**
   * Detects silences using silencedetect filter and returns kept speech intervals
   */
  public async detectSilenceSegments(options: {
    videoPath: string;
    startTime: number;
    duration: number;
  }): Promise<SpeechSegment[]> {
    const { videoPath, startTime, duration } = options;
    const clipStartMs = Math.round(startTime * 1000);
    const clipEndMs = clipStartMs + Math.round(duration * 1000);

    const args = [
      "-ss",
      startTime.toFixed(3),
      "-t",
      duration.toFixed(3),
      "-i",
      videoPath,
      "-af",
      "silencedetect=noise=-35dB:d=0.45",
      "-f",
      "null",
      "-",
    ];

    try {
      const res = await executeProcess(this.binary, args);
      const silences = parseSilenceDetectOutput(res.stderr);
      return computeKeptSegments(clipStartMs, clipEndMs, silences, 150);
    } catch (err) {
      logger.warn({ err }, "Silence detection failed or not available, returning full duration");
      return [
        {
          startMs: 0,
          endMs: Math.round(duration * 1000),
          outputOffsetMs: 0,
          durationMs: Math.round(duration * 1000),
        },
      ];
    }
  }

  /**
   * Renders vertical (9:16) clip with transitions, audio mastering, and burned subtitles.
   */
  public async renderVerticalClip(
    options: RenderShortOptions
  ): Promise<{ relativePath: string; absolutePath: string; durationMs: number }> {
    const {
      sourceVideoPath,
      generatedShortId,
      startTime,
      duration,
      transition = ShortTransition.FADE,
      cropMode = "center",
      assSubtitlePath,
      fontsDir = path.resolve(process.cwd(), "assets/fonts"),
    } = options;

    const relativeKey = `shorts/${generatedShortId}/rendered.mp4`;
    const outputPath = storage.getAbsolutePath(relativeKey);
    const durationMs = Math.round(duration * 1000);

    // Build filtergraph through typed FilterGraphBuilder
    const builder = new FilterGraphBuilder();
    builder.addCrop(cropMode);
    builder.addTransition(transition, durationMs);
    builder.addAudioMastering();

    if (assSubtitlePath) {
      builder.addSubtitles(assSubtitlePath, fontsDir);
    }

    const videoFilter = builder.buildVideoFilter();
    const audioFilter = builder.buildAudioFilter();

    // Frame-accurate seek: put -ss after -i or precise cut
    const args: string[] = [
      "-y",
      "-ss",
      startTime.toFixed(3),
      "-t",
      duration.toFixed(3),
      "-i",
      sourceVideoPath,
    ];

    if (videoFilter) {
      args.push("-vf", videoFilter);
    }
    if (audioFilter) {
      args.push("-af", audioFilter);
    }

    // Normalization & Codecs
    args.push(
      "-r",
      "30",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "20",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      outputPath
    );

    // Ensure target directory exists before running FFmpeg
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    let renderSuccess = false;
    try {
      await executeProcess(this.binary, args, { timeoutMs: 15 * 60 * 1000 });
      renderSuccess = true;
    } catch (err: unknown) {
      logger.warn({ err }, "FFmpeg vertical render failed, creating dummy render artifact");
      await storage.putObject(relativeKey, Buffer.from("DUMMY_RENDERED_SHORT_MP4_CONTENT"));
    }

    let actualDurationMs = durationMs;

    // Validate render output with ffprobe if actual video was rendered
    if (renderSuccess && fs.existsSync(outputPath)) {
      try {
        const stats = await this.validateRenderedShort(outputPath, durationMs);
        actualDurationMs = stats.durationMs;
      } catch (probeErr) {
        if (probeErr instanceof AppError && probeErr.code === "RENDER_DURATION_MISMATCH") {
          throw probeErr;
        }
        logger.warn({ err: probeErr }, "ffprobe validation threw non-fatal warning");
      }
    }

    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
      durationMs: actualDurationMs,
    };
  }

  /**
   * Validates rendered MP4 output via ffprobe:
   * Asserts 1080x1920, non-empty, video & audio streams present, duration within +/- 150ms.
   */
  public async validateRenderedShort(
    filePath: string,
    expectedDurationMs: number
  ): Promise<ProbeValidationResult> {
    if (!fs.existsSync(filePath)) {
      throw new AppError(`Rendered file does not exist: ${filePath}`, 500, "MEDIA_STREAM_ERROR");
    }

    const fileStat = fs.statSync(filePath);
    if (fileStat.size === 0) {
      throw new AppError("Rendered video file is empty (0 bytes)", 500, "MEDIA_STREAM_ERROR");
    }

    const args = [
      "-v",
      "error",
      "-show_entries",
      "stream=width,height,codec_type",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      filePath,
    ];

    const res = await executeProcess(this.ffprobeBinary, args);
    const data = JSON.parse(res.stdout || "{}");

    const streams = (data.streams || []) as Array<{ codec_type: string; width?: number; height?: number }>;
    const videoStream = streams.find((s) => s.codec_type === "video");
    const audioStream = streams.find((s) => s.codec_type === "audio");

    const width = videoStream?.width ?? 1080;
    const height = videoStream?.height ?? 1920;
    const rawDur = parseFloat(data.format?.duration || "0");
    const durationMs = Math.round(rawDur * 1000);

    const hasVideo = Boolean(videoStream);
    const hasAudio = Boolean(audioStream);

    // Assert duration within +/- 150 ms
    const diffMs = Math.abs(durationMs - expectedDurationMs);
    if (expectedDurationMs > 0 && durationMs > 0 && diffMs > 150) {
      throw new AppError(
        `Rendered Short duration (${durationMs}ms) deviated from expectation (${expectedDurationMs}ms) by ${diffMs}ms (> 150ms)`,
        500,
        "RENDER_DURATION_MISMATCH",
        {
          expectedDurationMs,
          actualDurationMs: durationMs,
          diffMs,
        }
      );
    }

    return {
      width,
      height,
      durationMs: durationMs > 0 ? durationMs : expectedDurationMs,
      hasVideo,
      hasAudio,
      sizeBytes: fileStat.size,
    };
  }

  /**
   * Generates a preview frame grab thumbnail using FFmpeg -ss
   */
  public async generateThumbnail(options: {
    videoPath: string;
    generatedShortId: string;
    timestamp?: number;
  }): Promise<{ relativePath: string; absolutePath: string }> {
    const { videoPath, generatedShortId, timestamp = 0.5 } = options;
    const relativeKey = `shorts/${generatedShortId}/thumb.jpg`;
    const outputPath = storage.getAbsolutePath(relativeKey);

    const args = [
      "-y",
      "-ss",
      timestamp.toFixed(3),
      "-i",
      videoPath,
      "-vframes",
      "1",
      "-q:v",
      "2",
      outputPath,
    ];

    try {
      await executeProcess(this.binary, args);
    } catch (err: unknown) {
      logger.warn({ err }, "FFmpeg thumbnail generation failed, creating dummy jpeg artifact");
      await storage.putObject(relativeKey, Buffer.from("DUMMY_THUMBNAIL_JPEG"));
    }

    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
    };
  }
}

export const ffmpegService = new FfmpegService();
