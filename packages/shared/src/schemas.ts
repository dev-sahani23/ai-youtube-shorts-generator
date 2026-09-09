import { z } from "zod";
import { ProcessingStatus, UploadStatus, ShortStatus, YouTubeAccount } from "@prisma/client";

// Legal state transition maps
export const LEGAL_PROCESSING_TRANSITIONS: Record<ProcessingStatus, ProcessingStatus[]> = {
  [ProcessingStatus.QUEUED]: [ProcessingStatus.DOWNLOADING, ProcessingStatus.FAILED],
  [ProcessingStatus.DOWNLOADING]: [ProcessingStatus.EXTRACTING_AUDIO, ProcessingStatus.FAILED],
  [ProcessingStatus.EXTRACTING_AUDIO]: [ProcessingStatus.TRANSCRIBING, ProcessingStatus.FAILED],
  [ProcessingStatus.TRANSCRIBING]: [ProcessingStatus.ANALYZING, ProcessingStatus.FAILED],
  [ProcessingStatus.ANALYZING]: [ProcessingStatus.SELECTING_CLIPS, ProcessingStatus.FAILED],
  [ProcessingStatus.SELECTING_CLIPS]: [ProcessingStatus.RENDERING, ProcessingStatus.READY_FOR_REVIEW, ProcessingStatus.FAILED],
  [ProcessingStatus.RENDERING]: [ProcessingStatus.GENERATING_SUBTITLES, ProcessingStatus.READY_FOR_REVIEW, ProcessingStatus.FAILED],
  [ProcessingStatus.GENERATING_SUBTITLES]: [ProcessingStatus.READY_FOR_REVIEW, ProcessingStatus.FAILED],
  [ProcessingStatus.READY_FOR_REVIEW]: [ProcessingStatus.RENDERING, ProcessingStatus.UPLOADING, ProcessingStatus.FAILED],
  [ProcessingStatus.UPLOADING]: [ProcessingStatus.PUBLISHED, ProcessingStatus.FAILED],
  [ProcessingStatus.PUBLISHED]: [],
  [ProcessingStatus.FAILED]: [ProcessingStatus.QUEUED, ProcessingStatus.DOWNLOADING, ProcessingStatus.EXTRACTING_AUDIO, ProcessingStatus.TRANSCRIBING, ProcessingStatus.ANALYZING, ProcessingStatus.SELECTING_CLIPS, ProcessingStatus.RENDERING, ProcessingStatus.GENERATING_SUBTITLES, ProcessingStatus.UPLOADING],
};

export function isLegalProcessingTransition(current: ProcessingStatus, next: ProcessingStatus): boolean {
  const allowed = LEGAL_PROCESSING_TRANSITIONS[current] || [];
  return allowed.includes(next);
}

// ==========================================
// Subtitle Style Config Schema
// ==========================================
export const SubtitleStyleConfigSchema = z.object({
  fontFamily: z.string().default("Montserrat-Bold"),
  fontSize: z.number().int().min(12).max(120).default(38),
  primaryColor: z.string().default("&H00FFFFFF"), // ASS format &HAABBGGRR
  highlightColor: z.string().default("&H0000FFFF"), // Karaoke active color (Yellow)
  outlineColor: z.string().default("&H00000000"),
  outlineWidth: z.number().min(0).max(10).default(3),
  backColor: z.string().default("&H80000000"), // shadow/box color
  position: z.enum(["center", "bottom", "top"]).default("bottom"),
  alignment: z.number().int().min(1).max(9).default(2), // 2 = bottom-center in ASS
  marginV: z.number().int().min(0).max(500).default(220), // safe margin from YouTube Shorts UI
  marginH: z.number().int().min(0).max(500).default(60),
  maxLines: z.number().int().min(1).max(3).default(2),
  maxCharsPerLine: z.number().int().min(10).max(40).default(24),
  karaokeEffect: z.boolean().default(true),
});
export type SubtitleStyleConfig = z.infer<typeof SubtitleStyleConfigSchema>;

// ==========================================
// API Request / Response Schemas
// ==========================================
export const YouTubeUrlRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}(\S*)?$/;

export const SubmitSourceVideoRequestSchema = z.object({
  youtubeUrl: z.string().url().regex(YouTubeUrlRegex, "Invalid YouTube video URL format"),
  ownershipConfirmed: z.literal(true, {
    errorMap: () => ({ message: "You must confirm you own or are authorized to process this video" }),
  }),
});
export type SubmitSourceVideoRequest = z.infer<typeof SubmitSourceVideoRequestSchema>;

export const UpdateShortRequestSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(5000).optional(),
  hashtags: z.array(z.string()).optional(),
  startTime: z.number().min(0).optional(),
  endTime: z.number().min(0).optional(),
  subtitleStyle: SubtitleStyleConfigSchema.partial().optional(),
});
export type UpdateShortRequest = z.infer<typeof UpdateShortRequestSchema>;

export const RenderShortRequestSchema = z.object({
  forceRerender: z.boolean().optional().default(false),
});
export type RenderShortRequest = z.infer<typeof RenderShortRequestSchema>;

export const ApproveShortRequestSchema = z.object({
  approved: z.boolean().default(true),
});
export type ApproveShortRequest = z.infer<typeof ApproveShortRequestSchema>;

export const UploadShortRequestSchema = z.object({
  youTubeAccountId: z.string().uuid("Invalid YouTube account ID").optional(),
});
export type UploadShortRequest = z.infer<typeof UploadShortRequestSchema>;

export const AuthRegisterRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
export type AuthRegisterRequest = z.infer<typeof AuthRegisterRequestSchema>;

export const AuthLoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, "Password is required"),
});
export type AuthLoginRequest = z.infer<typeof AuthLoginRequestSchema>;
