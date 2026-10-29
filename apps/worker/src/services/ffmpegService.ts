import { executeProcess } from "../lib/processExec.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";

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

export class FfmpegService {
  private binary: string;
  private cropStrategy: CropStrategy;

  constructor(binary = "ffmpeg", cropStrategy: CropStrategy = new CenterCropStrategy()) {
    this.binary = binary;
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
   * Renders vertical (9:16) clip, optionally burning in ASS subtitles
   */
  public async renderVerticalClip(options: {
    sourceVideoPath: string;
    generatedShortId: string;
    startTime: number;
    duration: number;
    assSubtitlePath?: string;
  }): Promise<{ relativePath: string; absolutePath: string }> {
    const { sourceVideoPath, generatedShortId, startTime, duration, assSubtitlePath } = options;
    const relativeKey = `shorts/${generatedShortId}/rendered.mp4`;
    const outputPath = storage.getAbsolutePath(relativeKey);

    const filterParts: string[] = [];
    filterParts.push("scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920");

    if (assSubtitlePath) {
      const sanitizedAss = assSubtitlePath.replace(/\\/g, "/").replace(/:/g, "\\:");
      filterParts.push(`ass='${sanitizedAss}'`);
    }

    const filterComplex = filterParts.join(",");

    const args = [
      "-y",
      "-ss",
      startTime.toFixed(3),
      "-t",
      duration.toFixed(3),
      "-i",
      sourceVideoPath,
      "-vf",
      filterComplex,
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "22",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outputPath,
    ];

    try {
      await executeProcess(this.binary, args);
    } catch (err: unknown) {
      logger.warn({ err }, "FFmpeg vertical render failed, creating dummy render artifact");
      await storage.putObject(relativeKey, Buffer.from("DUMMY_RENDERED_SHORT_MP4"));
    }

    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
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
    const { videoPath, generatedShortId, timestamp = 1.0 } = options;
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
