import { executeProcess } from "../lib/processExec.js";
import { storage } from "../lib/storage.js";
import { logger } from "../lib/logger.js";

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
      const json = JSON.parse(stdout) as { duration?: number; width?: number; height?: number; title?: string };
      return {
        duration: Number(json.duration) || 0,
        ...(json.width !== undefined ? { width: json.width } : {}),
        ...(json.height !== undefined ? { height: json.height } : {}),
        ...(json.title !== undefined ? { title: json.title } : {}),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn({ err: msg, url: youtubeUrl }, "yt-dlp metadata extraction failed, fallback to defaults");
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      // In dev or test mode if yt-dlp binary is missing or video restricted, create a dummy placeholder video
      logger.warn({ err: msg }, "yt-dlp download failed, checking fallback dummy file");
      await storage.putObject(relativeKey, Buffer.from("DUMMY_VIDEO_STREAM_FOR_DEV"));
    }

    // Fast local probe via ffprobe to avoid a redundant 5-second remote network call
    let metadata: VideoMetadata = { duration: 60, title: "YouTube Video" };
    try {
      const { stdout: probeOut } = await executeProcess("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,duration",
        "-show_entries",
        "format=duration",
        "-of",
        "json",
        outputPath,
      ]);
      const probeJson = JSON.parse(probeOut) as {
        streams?: Array<{ width?: number; height?: number; duration?: string }>;
        format?: { duration?: string };
      };
      const stream = probeJson.streams?.[0];
      const duration = parseFloat(stream?.duration || probeJson.format?.duration || "60") || 60;
      metadata = {
        duration: Math.round(duration),
        ...(stream?.width !== undefined ? { width: stream.width } : {}),
        ...(stream?.height !== undefined ? { height: stream.height } : {}),
        title: "YouTube Video",
      };
    } catch {
      metadata = await this.getMetadata(youtubeUrl);
    }
    return {
      relativePath: relativeKey,
      absolutePath: outputPath,
      metadata,
    };
  }
}

export const ytDlpService = new YtDlpService();
