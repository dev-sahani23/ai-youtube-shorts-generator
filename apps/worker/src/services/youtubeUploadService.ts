import crypto from "crypto";
import { google } from "googleapis";
import fs from "fs";
import { config } from "../config/index.js";
import { logger } from "../lib/logger.js";

export interface YouTubeUploadParams {
  videoFilePath: string;
  title: string;
  description: string;
  tags: string[];
  accessToken: string;
  refreshToken?: string;
  srtFilePath?: string;
}

export interface YouTubeUploadResult {
  videoId: string;
  youtubeUrl: string;
}

// Symmetric encryption helper for OAuth tokens
export function encryptToken(plainText: string, secretKey = config.TOKEN_ENCRYPTION_KEY): string {
  const iv = crypto.randomBytes(16);
  const key = crypto.scryptSync(secretKey, "salt", 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");

  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decryptToken(encryptedData: string, secretKey = config.TOKEN_ENCRYPTION_KEY): string {
  const parts = encryptedData.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }

  const ivHex = parts[0];
  const authTagHex = parts[1];
  const encryptedText = parts[2];

  if (!ivHex || !authTagHex || !encryptedText) {
    throw new Error("Invalid encrypted token segments");
  }

  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const key = crypto.scryptSync(secretKey, "salt", 32);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = decipher.update(encryptedText, "hex", "utf8") + decipher.final("utf8");

  return decrypted;
}

export class YouTubeUploadService {
  private isMockMode: boolean;

  constructor(isMockMode = config.YOUTUBE_MOCK_MODE) {
    this.isMockMode = isMockMode;
  }

  public async uploadShort(params: YouTubeUploadParams): Promise<YouTubeUploadResult> {
    if (this.isMockMode) {
      logger.info(
        { title: params.title, mock: true },
        "Simulating YouTube Short upload in Mock/Dev mode"
      );
      const mockVideoId = "mock_" + crypto.randomBytes(6).toString("hex");
      return {
        videoId: mockVideoId,
        youtubeUrl: `https://youtube.com/shorts/${mockVideoId}`,
      };
    }

    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({
      access_token: params.accessToken,
      ...(params.refreshToken ? { refresh_token: params.refreshToken } : {}),
    });

    const youtube = google.youtube({ version: "v3", auth: oauth2Client });

    // Step 1: Upload video file via Resumable Upload
    const res = await youtube.videos.insert({
      part: ["snippet", "status"],
      requestBody: {
        snippet: {
          title: params.title,
          description: params.description,
          tags: params.tags,
          categoryId: "22", // People & Blogs default
        },
        status: {
          privacyStatus: "private", // Safe default: uploaded as private until user makes public
          selfDeclaredMadeForKids: false,
        },
      },
      media: {
        body: fs.createReadStream(params.videoFilePath),
      },
    });

    const videoId = res.data.id;
    if (!videoId) {
      throw new Error("Failed to obtain video ID from YouTube upload response");
    }

    // Step 2: Upload caption track if SRT file provided
    if (params.srtFilePath && fs.existsSync(params.srtFilePath)) {
      try {
        await youtube.captions.insert({
          part: ["snippet"],
          requestBody: {
            snippet: {
              videoId,
              language: "en",
              name: "English (AI Generated)",
              isDraft: false,
            },
          },
          media: {
            body: fs.createReadStream(params.srtFilePath),
          },
        });
        logger.info({ videoId }, "Uploaded captions track to YouTube Short");
      } catch (captionErr: unknown) {
        const msg = captionErr instanceof Error ? captionErr.message : String(captionErr);
        logger.warn({ err: msg }, "Warning: Failed to attach captions to video");
      }
    }

    return {
      videoId,
      youtubeUrl: `https://youtube.com/shorts/${videoId}`,
    };
  }
}

export const youtubeUploadService = new YouTubeUploadService();
