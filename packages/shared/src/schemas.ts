import { z } from "zod";
import { IllegalStateTransitionError } from "./errors.js";

// ==========================================
// 1. Enums as const & Derived Types
// ==========================================
export const BoundaryType = {
  SENTENCE: "SENTENCE",
  TOPIC_SHIFT: "TOPIC_SHIFT",
  PAUSE: "PAUSE",
  SCENE_CUT: "SCENE_CUT",
  MODEL_PICK: "MODEL_PICK",
} as const;
export type BoundaryType = (typeof BoundaryType)[keyof typeof BoundaryType];

export const SubtitleAnimation = {
  NONE: "NONE",
  FADE: "FADE",
  POP: "POP",
  SLIDE_UP: "SLIDE_UP",
  TYPEWRITER: "TYPEWRITER",
  BOUNCE: "BOUNCE",
  KARAOKE_SWEEP: "KARAOKE_SWEEP",
} as const;
export type SubtitleAnimation = (typeof SubtitleAnimation)[keyof typeof SubtitleAnimation];

export const ShortTransition = {
  NONE: "NONE",
  FADE: "FADE",
  CROSSFADE: "CROSSFADE",
  ZOOM_PUNCH: "ZOOM_PUNCH",
} as const;
export type ShortTransition = (typeof ShortTransition)[keyof typeof ShortTransition];

export const ProcessingStatus = {
  QUEUED: "QUEUED",
  DOWNLOADING: "DOWNLOADING",
  EXTRACTING_AUDIO: "EXTRACTING_AUDIO",
  TRANSCRIBING: "TRANSCRIBING",
  ANALYZING: "ANALYZING",
  SELECTING_CLIPS: "SELECTING_CLIPS",
  RENDERING: "RENDERING",
  GENERATING_SUBTITLES: "GENERATING_SUBTITLES",
  READY_FOR_REVIEW: "READY_FOR_REVIEW",
  UPLOADING: "UPLOADING",
  PUBLISHED: "PUBLISHED",
  FAILED: "FAILED",
} as const;
export type ProcessingStatus = (typeof ProcessingStatus)[keyof typeof ProcessingStatus];

export const ShortStatus = {
  DRAFT: "DRAFT",
  RENDERING: "RENDERING",
  READY: "READY",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  PUBLISHED: "PUBLISHED",
  FAILED: "FAILED",
} as const;
export type ShortStatus = (typeof ShortStatus)[keyof typeof ShortStatus];

export const UploadStatus = {
  PENDING: "PENDING",
  UPLOADING: "UPLOADING",
  PUBLISHED: "PUBLISHED",
  FAILED: "FAILED",
} as const;
export type UploadStatus = (typeof UploadStatus)[keyof typeof UploadStatus];

export const Role = {
  USER: "USER",
  ADMIN: "ADMIN",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

// ==========================================
// 2. Legal State Transitions & State Machine
// ==========================================
export const LEGAL_PROCESSING_TRANSITIONS: Record<ProcessingStatus, readonly ProcessingStatus[]> = {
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
  [ProcessingStatus.FAILED]: [
    ProcessingStatus.QUEUED,
    ProcessingStatus.DOWNLOADING,
    ProcessingStatus.EXTRACTING_AUDIO,
    ProcessingStatus.TRANSCRIBING,
    ProcessingStatus.ANALYZING,
    ProcessingStatus.SELECTING_CLIPS,
    ProcessingStatus.RENDERING,
    ProcessingStatus.GENERATING_SUBTITLES,
    ProcessingStatus.UPLOADING,
  ],
} as const;

export function isLegalProcessingTransition(current: ProcessingStatus, next: ProcessingStatus): boolean {
  const allowed = LEGAL_PROCESSING_TRANSITIONS[current] ?? [];
  return allowed.includes(next);
}

export function assertLegalTransition(current: ProcessingStatus, next: ProcessingStatus): void {
  if (!isLegalProcessingTransition(current, next)) {
    throw new IllegalStateTransitionError(current, next);
  }
}

// ==========================================
// 3. AI Scoring Weights for Candidates
// ==========================================
export const CANDIDATE_SCORING_WEIGHTS = {
  hookStrength: 0.25,
  retentionPotential: 0.20,
  standaloneContext: 0.15,
  informationDensity: 0.10,
  curiositySurprise: 0.10,
  emotionalImpact: 0.05,
  entertainmentValue: 0.05,
  clarity: 0.05,
  completeness: 0.05,
} as const satisfies Record<string, number>;

export function calculateCandidateOverallScore(scores: {
  hookStrength: number;
  retentionPotential: number;
  standaloneContext: number;
  informationDensity: number;
  curiositySurprise: number;
  emotionalImpact: number;
  entertainmentValue: number;
  clarity: number;
  completeness: number;
}): number {
  const weighted =
    scores.hookStrength * CANDIDATE_SCORING_WEIGHTS.hookStrength +
    scores.retentionPotential * CANDIDATE_SCORING_WEIGHTS.retentionPotential +
    scores.standaloneContext * CANDIDATE_SCORING_WEIGHTS.standaloneContext +
    scores.informationDensity * CANDIDATE_SCORING_WEIGHTS.informationDensity +
    scores.curiositySurprise * CANDIDATE_SCORING_WEIGHTS.curiositySurprise +
    scores.emotionalImpact * CANDIDATE_SCORING_WEIGHTS.emotionalImpact +
    scores.entertainmentValue * CANDIDATE_SCORING_WEIGHTS.entertainmentValue +
    scores.clarity * CANDIDATE_SCORING_WEIGHTS.clarity +
    scores.completeness * CANDIDATE_SCORING_WEIGHTS.completeness;

  return Math.round(weighted * 10) / 10;
}

// ==========================================
// 4. Adaptive Clips, Subtitles & Render Schemas
// ==========================================
export const ClipWindowSchema = z
  .object({
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().nonnegative(),
    hookText: z.string(),
    topicSummary: z.string(),
    selectionReason: z.string(),
    startBoundary: z.nativeEnum(BoundaryType),
    endBoundary: z.nativeEnum(BoundaryType),
    completenessScore: z.number().min(0).max(1),
    predictedRetention: z.number().min(0).max(1),
  })
  .refine((w) => w.endMs > w.startMs, {
    message: "endMs must be greater than startMs",
  });
export type ClipWindow = z.infer<typeof ClipWindowSchema>;

export const SubtitleWordSchema = z.object({
  text: z.string(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  emphasis: z.boolean().default(false),
});
export type SubtitleWord = z.infer<typeof SubtitleWordSchema>;

export const SubtitleChunkSchema = z.object({
  index: z.number().int().nonnegative(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  lines: z.array(z.string()).min(1).max(2),
  words: z.array(SubtitleWordSchema),
});
export type SubtitleChunk = z.infer<typeof SubtitleChunkSchema>;

export const SubtitleStyleSchema = z.object({
  fontFamily: z.string().default("Montserrat-Bold"),
  fontSizePx: z.number().positive().default(38),
  primaryColor: z.string().default("&H00FFFFFF"),
  highlightColor: z.string().default("&H0000FFFF"),
  outlineColor: z.string().default("&H00000000"),
  outlineWidth: z.number().nonnegative().default(3),
  shadow: z.number().nonnegative().default(1),
  alignment: z.number().int().min(1).max(9).default(2),
  marginV: z.number().nonnegative().default(480),
  uppercase: z.boolean().default(true),
  animation: z.nativeEnum(SubtitleAnimation).default(SubtitleAnimation.KARAOKE_SWEEP),
  animationInMs: z.number().nonnegative().default(150),
  animationOutMs: z.number().nonnegative().default(150),
  maxWordsPerChunk: z.number().int().positive().default(4),
  maxCharsPerLine: z.number().int().positive().default(18),
  preset: z.string().default("karaoke-neon"),
});
export type SubtitleStyle = z.infer<typeof SubtitleStyleSchema>;

export const CropModeSchema = z.enum(["center", "blur-background"]);
export type CropMode = z.infer<typeof CropModeSchema>;

export const ClipSegmentSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  label: z.string().optional(),
});
export type ClipSegment = z.infer<typeof ClipSegmentSchema>;

export const RenderPlanSchema = z.object({
  segments: z.array(ClipSegmentSchema).min(1),
  transition: z.nativeEnum(ShortTransition).default(ShortTransition.FADE),
  trimSilence: z.boolean().default(false),
  hookOverlayText: z.string().optional(),
  crop: CropModeSchema.default("center"),
});
export type RenderPlan = z.infer<typeof RenderPlanSchema>;

export const SubtitleStyleConfigSchema = z.object({
  fontFamily: z.string().default("Montserrat-Bold"),
  fontSize: z.number().int().min(12).max(120).default(38),
  fontSizePx: z.number().positive().optional(),
  primaryColor: z.string().default("&H00FFFFFF"),
  highlightColor: z.string().default("&H0000FFFF"),
  outlineColor: z.string().default("&H00000000"),
  outlineWidth: z.number().min(0).max(10).default(3),
  shadow: z.number().nonnegative().default(1),
  backColor: z.string().default("&H80000000"),
  position: z.enum(["center", "bottom", "top"]).default("bottom"),
  alignment: z.number().int().min(1).max(9).default(2),
  marginV: z.number().int().min(0).max(1000).default(480),
  marginH: z.number().int().min(0).max(500).default(60),
  maxLines: z.number().int().min(1).max(3).default(2),
  maxCharsPerLine: z.number().int().min(10).max(40).default(18),
  maxWordsPerChunk: z.number().int().min(1).max(12).default(4),
  karaokeEffect: z.boolean().default(true),
  uppercase: z.boolean().default(true),
  animation: z.nativeEnum(SubtitleAnimation).default(SubtitleAnimation.KARAOKE_SWEEP),
  animationInMs: z.number().nonnegative().default(150),
  animationOutMs: z.number().nonnegative().default(150),
  preset: z.string().default("karaoke-neon"),
});
export type SubtitleStyleConfig = z.infer<typeof SubtitleStyleConfigSchema>;

// ==========================================
// 5. API Input Schemas
// ==========================================
export const YouTubeUrlRegex =
  /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{11}(\S*)?$/;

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
  startMs: z.number().int().nonnegative().optional(),
  endMs: z.number().int().nonnegative().optional(),
  transition: z.nativeEnum(ShortTransition).optional(),
  trimSilence: z.boolean().optional(),
  hookOverlayText: z.string().nullable().optional(),
  subtitleStyle: SubtitleStyleConfigSchema.partial().optional(),
  style: SubtitleStyleSchema.partial().optional(),
});
export type UpdateShortRequest = z.infer<typeof UpdateShortRequestSchema>;

export const RenderShortRequestSchema = z.object({
  forceRerender: z.boolean().optional().default(false),
  plan: RenderPlanSchema.optional(),
});
export type RenderShortRequest = z.infer<typeof RenderShortRequestSchema>;

export const SuggestBoundsRequestSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
});
export type SuggestBoundsRequest = z.infer<typeof SuggestBoundsRequestSchema>;

export const SuggestBoundsResponseSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  startBoundary: z.nativeEnum(BoundaryType),
  endBoundary: z.nativeEnum(BoundaryType),
  reason: z.string(),
});
export type SuggestBoundsResponse = z.infer<typeof SuggestBoundsResponseSchema>;

export const ApproveShortRequestSchema = z.object({
  approved: z.boolean().default(true),
});
export type ApproveShortRequest = z.infer<typeof ApproveShortRequestSchema>;

export const UploadShortRequestSchema = z.object({
  youTubeAccountId: z.string().uuid("Invalid YouTube account ID").optional(),
});
export type UploadShortRequest = z.infer<typeof UploadShortRequestSchema>;

export const AuthRegisterRequestSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters long"),
});
export type AuthRegisterRequest = z.infer<typeof AuthRegisterRequestSchema>;

export const AuthLoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, "Password is required"),
});
export type AuthLoginRequest = z.infer<typeof AuthLoginRequestSchema>;

export const AuthChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters long"),
});
export type AuthChangePasswordRequest = z.infer<typeof AuthChangePasswordSchema>;

export const AuthUpdateProfileSchema = z.object({
  email: z.string().email().optional(),
});
export type AuthUpdateProfileRequest = z.infer<typeof AuthUpdateProfileSchema>;

export const SourceVideoListQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.nativeEnum(ProcessingStatus).optional(),
  q: z.string().trim().max(100).optional(),
});
export type SourceVideoListQuery = z.infer<typeof SourceVideoListQuerySchema>;

// ==========================================
// 6. Response DTO Schemas (Guaranteed Safe)
// ==========================================
export const UserDTOSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.nativeEnum(Role),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
});
export type UserDTO = z.infer<typeof UserDTOSchema>;

export const YouTubeAccountDTOSchema = z.object({
  id: z.string().uuid(),
  channelId: z.string(),
  channelTitle: z.string().nullable(),
  isConnected: z.boolean(),
  needsReauth: z.boolean().default(false),
  createdAt: z.coerce.date(),
});
export type YouTubeAccountDTO = z.infer<typeof YouTubeAccountDTOSchema>;

export const ProcessingJobDTOSchema = z.object({
  id: z.string().uuid(),
  sourceVideoId: z.string().uuid(),
  status: z.nativeEnum(ProcessingStatus),
  currentStage: z.string().nullable(),
  progress: z.number().int().min(0).max(100),
  stageMetadata: z.unknown().nullable(),
  error: z.string().nullable(),
  errorCode: z.string().nullable(),
  retryCount: z.number().int(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type ProcessingJobDTO = z.infer<typeof ProcessingJobDTOSchema>;

export const TranscriptSegmentDTOSchema = z.object({
  id: z.string().uuid(),
  transcriptId: z.string().uuid(),
  orderIndex: z.number().int(),
  startTime: z.number(),
  endTime: z.number(),
  text: z.string(),
  words: z.unknown().nullable(),
});
export type TranscriptSegmentDTO = z.infer<typeof TranscriptSegmentDTOSchema>;

export const TranscriptDTOSchema = z.object({
  id: z.string().uuid(),
  sourceVideoId: z.string().uuid(),
  language: z.string(),
  segments: z.array(TranscriptSegmentDTOSchema),
  createdAt: z.coerce.date(),
});
export type TranscriptDTO = z.infer<typeof TranscriptDTOSchema>;

export const ClipCandidateDTOSchema = z.object({
  id: z.string().uuid(),
  sourceVideoId: z.string().uuid(),
  startTime: z.number(),
  endTime: z.number(),
  startMs: z.number().int().default(0),
  endMs: z.number().int().default(0),
  durationMs: z.number().int().default(0),
  duration: z.number().optional(),
  hookText: z.string().default(""),
  topicSummary: z.string().default(""),
  selectionReason: z.string().default(""),
  startBoundary: z.nativeEnum(BoundaryType).default(BoundaryType.SENTENCE),
  endBoundary: z.nativeEnum(BoundaryType).default(BoundaryType.SENTENCE),
  completenessScore: z.number().default(0),
  predictedRetention: z.number().default(0),
  segments: z.unknown().nullable().optional(),
  transcriptText: z.string(),
  reasoning: z.string().nullable(),
  hookStrength: z.number(),
  retentionPotential: z.number(),
  standaloneContext: z.number(),
  informationDensity: z.number(),
  entertainmentValue: z.number(),
  emotionalImpact: z.number(),
  curiositySurprise: z.number(),
  clarity: z.number(),
  completeness: z.number(),
  overallScore: z.number(),
  rank: z.number().nullable(),
  selected: z.boolean(),
  createdAt: z.coerce.date(),
});
export type ClipCandidateDTO = z.infer<typeof ClipCandidateDTOSchema>;

export const SubtitleTrackDTOSchema = z.object({
  id: z.string().uuid(),
  generatedShortId: z.string().uuid(),
  preset: z.string().default("karaoke-neon"),
  animation: z.nativeEnum(SubtitleAnimation).default(SubtitleAnimation.KARAOKE_SWEEP),
  chunkCount: z.number().int().default(0),
  chunks: z.unknown().nullable().optional(),
  emphasisWords: z.unknown().nullable().optional(),
  styleConfig: SubtitleStyleConfigSchema,
  srtPath: z.string().nullable(),
  assPath: z.string().nullable(),
});
export type SubtitleTrackDTO = z.infer<typeof SubtitleTrackDTOSchema>;

export const UploadJobDTOSchema = z.object({
  id: z.string().uuid(),
  generatedShortId: z.string().uuid(),
  youtubeAccountId: z.string().uuid(),
  status: z.nativeEnum(UploadStatus),
  youtubeVideoId: z.string().nullable(),
  youtubeUrl: z.string().nullable(),
  error: z.string().nullable(),
  retryCount: z.number().int(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type UploadJobDTO = z.infer<typeof UploadJobDTOSchema>;

export const GeneratedShortDTOSchema = z.object({
  id: z.string().uuid(),
  sourceVideoId: z.string().uuid(),
  clipCandidateId: z.string().uuid().nullable(),
  title: z.string(),
  description: z.string(),
  hashtags: z.array(z.string()),
  startTime: z.number(),
  endTime: z.number(),
  durationMs: z.number().int().default(0),
  transition: z.nativeEnum(ShortTransition).default(ShortTransition.FADE),
  trimSilence: z.boolean().default(false),
  hookOverlayText: z.string().nullable().optional(),
  needsRerender: z.boolean().default(false),
  storagePath: z.string().nullable(),
  thumbnailPath: z.string().nullable(),
  status: z.nativeEnum(ShortStatus),
  version: z.number().int().default(0),
  renderIsStale: z.boolean(),
  subtitleTrack: SubtitleTrackDTOSchema.nullable().optional(),
  clipCandidate: ClipCandidateDTOSchema.nullable().optional(),
  uploadJobs: z.array(UploadJobDTOSchema).optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type GeneratedShortDTO = z.infer<typeof GeneratedShortDTOSchema>;

export const SourceVideoDTOSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  youtubeUrl: z.string(),
  youtubeVideoId: z.string(),
  title: z.string().nullable(),
  duration: z.number().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  ownershipConfirmed: z.boolean(),
  status: z.nativeEnum(ProcessingStatus),
  processingJobs: z.array(ProcessingJobDTOSchema).optional(),
  shortsCount: z.number().int().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type SourceVideoDTO = z.infer<typeof SourceVideoDTOSchema>;

export const DashboardStatsDTOSchema = z.object({
  totalVideos: z.number().int(),
  queuedVideos: z.number().int(),
  completedVideos: z.number().int(),
  failedVideos: z.number().int(),
  totalShorts: z.number().int(),
  publishedShorts: z.number().int(),
  approvedShorts: z.number().int(),
  connectedChannels: z.number().int(),
  quotaEstimatePercent: z.number().min(0).max(100),
});
export type DashboardStatsDTO = z.infer<typeof DashboardStatsDTOSchema>;

// ==========================================
// 7. Realtime Pipeline SSE Event Types
// ==========================================
export type PipelineSseEvent =
  | {
      readonly type: "stage";
      readonly sourceVideoId: string;
      readonly stage: ProcessingStatus;
      readonly progress: number;
      readonly message?: string;
      readonly timestamp: string;
    }
  | {
      readonly type: "progress";
      readonly sourceVideoId: string;
      readonly stage: string;
      readonly progress: number;
      readonly message?: string;
      readonly timestamp: string;
    }
  | {
      readonly type: "done";
      readonly sourceVideoId: string;
      readonly message?: string;
      readonly timestamp: string;
    }
  | {
      readonly type: "error";
      readonly sourceVideoId: string;
      readonly error: string;
      readonly errorCode: string;
      readonly timestamp: string;
    };
