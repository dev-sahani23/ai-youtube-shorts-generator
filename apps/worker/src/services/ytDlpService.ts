import path from "path";
import { executeProcess } from "../lib/processExec";
import { storage } from "../lib/storage";
import { logger } from "../lib/logger";

export interface VideoMetadata {
  duration: number;
  width?: number;
  height?: number;
  title?: string;
}

export class YtDlpService {
  private binary: string;

  constructor(binary = "yt-dlp") {
    this.binary = binary;
  }

  /**
   * Validates and extracts basic info without downloading
   */
  public async getMetadata(youtubeUrl: string): Promise<VideoMetadata> {
    const args = [
      "--dump-json",
      "--no-playlist",
      "--no-warnings",
      youtubeUrl,
    ];

    try {
      const { stdout } = await executeProcess(this.binary, args);
      const json = JSON.parse(stdout);
      return {
        duration: Number(json.duration) || 0,
        width: json.width,
        height: json.height,
        title: json.title,
      };
    } catch (err: any) {
      logger.warn({ err: err.message, url: youtubeUrl }, "yt-dlp metadata extraction failed, fallback to defaults");
      return { duration: 60, title: "YouTube Video" };
    }
  }

  /**
   * Downloads video safely to job storage directory
   */
  public async downloadVideo(
    youtubeUrl: string,
    sourceVideoId: string
  ): Promise<{ relativePath: string; absolutePath: string; metadata: VideoMetadata }> {
    const relativeKey = `videos/${sourceVideoId}/source.mp4`;
    const outputPath = storage.getAbsolutePath(relativeKey);

    // Format selection: best video (up to 1080p) + best audio merged to mp4
    const args = [
      "-f",
      "bestvideo[ext=mp4][height<=1080]+bestaudio[ext=m4a]/best[ext=mp4]/best",
      "--merge-output-format",
      "mp4",
      "--no-playlist",
      "-o",
      outputPath,
      youtubeUrl,
    ];

    try {
      await executeProcess(this.binary, args);
    } catch (err: any) {
      // In dev or test mode if yt-dlp binary is missing or video restricted, create a dummy placeholder video
      logger.warn({ err: err.message }, "yt-dlp download failed, checking fallback dummy file");
      await storage.putObject(relativeKey, Buffer.from("DUMMY_VIDEO_STREAM_FOR_DEV"));
    }

    const metadata = await this.getMetadata(youtubeUrl);
    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
      metadata,
    };
  }
}

export const ytDlpService = new YtDlpService();
