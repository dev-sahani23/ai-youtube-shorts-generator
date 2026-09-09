import { z } from "zod";

export const QueueNames = {
  DOWNLOAD: "download",
  EXTRACT_AUDIO: "extract-audio",
  TRANSCRIBE: "transcribe",
  ANALYZE: "analyze",
  RENDER: "render",
  GENERATE_SUBTITLES: "generate-subtitles",
  UPLOAD: "upload",
  TEST_JOB: "test-job",
} as const;

export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];

export const BaseJobPayloadSchema = z.object({
  sourceVideoId: z.string().uuid(),
  processingJobId: z.string().uuid().optional(),
});

export const DownloadJobPayloadSchema = BaseJobPayloadSchema.extend({
  youtubeUrl: z.string(),
});
export type DownloadJobPayload = z.infer<typeof DownloadJobPayloadSchema>;

export const AudioExtractJobPayloadSchema = BaseJobPayloadSchema.extend({
  videoPath: z.string(),
});
export type AudioExtractJobPayload = z.infer<typeof AudioExtractJobPayloadSchema>;

export const TranscribeJobPayloadSchema = BaseJobPayloadSchema.extend({
  audioPath: z.string(),
});
export type TranscribeJobPayload = z.infer<typeof TranscribeJobPayloadSchema>;

export const AnalyzeJobPayloadSchema = BaseJobPayloadSchema.extend({
  transcriptId: z.string().uuid(),
});
export type AnalyzeJobPayload = z.infer<typeof AnalyzeJobPayloadSchema>;

export const RenderJobPayloadSchema = z.object({
  sourceVideoId: z.string().uuid(),
  generatedShortId: z.string().uuid(),
  forceRerender: z.boolean().default(false),
});
export type RenderJobPayload = z.infer<typeof RenderJobPayloadSchema>;

export const SubtitleJobPayloadSchema = z.object({
  generatedShortId: z.string().uuid(),
});
export type SubtitleJobPayload = z.infer<typeof SubtitleJobPayloadSchema>;

export const UploadJobPayloadSchema = z.object({
  uploadJobId: z.string().uuid(),
  generatedShortId: z.string().uuid(),
  youTubeAccountId: z.string().uuid(),
});
export type UploadJobPayload = z.infer<typeof UploadJobPayloadSchema>;

export const TestJobPayloadSchema = z.object({
  message: z.string(),
  processingJobId: z.string().uuid().optional(),
});
export type TestJobPayload = z.infer<typeof TestJobPayloadSchema>;
