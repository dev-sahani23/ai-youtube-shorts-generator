import type {
  UserDTO,
  YouTubeAccountDTO,
  SourceVideoDTO,
  ClipCandidateDTO,
  GeneratedShortDTO,
  TranscriptDTO,
  ProcessingJobDTO,
  DashboardStatsDTO,
  SubmitSourceVideoRequest,
  UpdateShortRequest,
  RenderShortRequest,
  ApproveShortRequest,
  UploadShortRequest,
  AuthLoginRequest,
  AuthRegisterRequest,
  AuthChangePasswordRequest,
  AuthUpdateProfileRequest,
  SourceVideoListQuery,
  UploadJobDTO,
} from "./schemas.js";
import type { SubtitlePreset } from "./presets.js";

export interface PaginatedSourceVideosResponse {
  readonly items: readonly SourceVideoDTO[];
  readonly nextCursor: string | null;
  readonly total: number;
}

export type ApiRoutes = {
  // Auth
  "POST /api/auth/register": {
    body: AuthRegisterRequest;
    query: Record<string, never>;
    res: { message: string; user: UserDTO };
  };
  "POST /api/auth/login": {
    body: AuthLoginRequest;
    query: Record<string, never>;
    res: { message: string; user: UserDTO };
  };
  "POST /api/auth/logout": {
    body: Record<string, never>;
    query: Record<string, never>;
    res: { message: string };
  };
  "GET /api/auth/me": {
    body: never;
    query: Record<string, never>;
    res: { user: UserDTO };
  };
  "PATCH /api/auth/me": {
    body: AuthUpdateProfileRequest;
    query: Record<string, never>;
    res: { message: string; user: UserDTO };
  };
  "POST /api/auth/change-password": {
    body: AuthChangePasswordRequest;
    query: Record<string, never>;
    res: { message: string };
  };

  // Dashboard
  "GET /api/dashboard/stats": {
    body: never;
    query: Record<string, never>;
    res: { stats: DashboardStatsDTO };
  };

  // Subtitle Presets
  "GET /api/subtitle-presets": {
    body: never;
    query: Record<string, never>;
    res: { presets: readonly SubtitlePreset[] };
  };

  // Source Videos
  "GET /api/source-videos": {
    body: never;
    query: SourceVideoListQuery;
    res: PaginatedSourceVideosResponse;
  };
  "POST /api/source-videos": {
    body: SubmitSourceVideoRequest;
    query: Record<string, never>;
    res: { message: string; sourceVideo: SourceVideoDTO };
  };
  "GET /api/source-videos/:id": {
    body: never;
    query: Record<string, never>;
    res: { sourceVideo: SourceVideoDTO };
  };
  "DELETE /api/source-videos/:id": {
    body: never;
    query: Record<string, never>;
    res: { message: string };
  };
  "GET /api/source-videos/:id/jobs/:jobId": {
    body: never;
    query: Record<string, never>;
    res: { job: ProcessingJobDTO };
  };
  "POST /api/source-videos/:id/jobs/:jobId/retry": {
    body: Record<string, never>;
    query: Record<string, never>;
    res: { message: string; job: ProcessingJobDTO };
  };
  "POST /api/source-videos/:id/jobs/:jobId/cancel": {
    body: Record<string, never>;
    query: Record<string, never>;
    res: { message: string };
  };
  "GET /api/source-videos/:id/transcript": {
    body: never;
    query: Record<string, never>;
    res: { transcript: TranscriptDTO };
  };
  "GET /api/source-videos/:id/shorts": {
    body: never;
    query: Record<string, never>;
    res: { shorts: readonly GeneratedShortDTO[] };
  };
  "GET /api/source-videos/:id/candidates": {
    body: never;
    query: Record<string, never>;
    res: { candidates: readonly ClipCandidateDTO[] };
  };
  "POST /api/source-videos/:id/candidates/:candidateId/promote": {
    body: Record<string, never>;
    query: Record<string, never>;
    res: { message: string; short: GeneratedShortDTO };
  };

  // Shorts
  "GET /api/shorts/:id": {
    body: never;
    query: Record<string, never>;
    res: { short: GeneratedShortDTO };
  };
  "PATCH /api/shorts/:id": {
    body: UpdateShortRequest;
    query: Record<string, never>;
    res: { message: string; short: GeneratedShortDTO };
  };
  "POST /api/shorts/:id/render": {
    body: RenderShortRequest;
    query: Record<string, never>;
    res: { message: string; shortId: string };
  };
  "POST /api/shorts/:id/approve": {
    body: ApproveShortRequest;
    query: Record<string, never>;
    res: { message: string; short: GeneratedShortDTO };
  };
  "POST /api/shorts/:id/upload": {
    body: UploadShortRequest;
    query: Record<string, never>;
    res: { message: string; uploadJob: UploadJobDTO };
  };
  "GET /api/shorts/:id/upload-status": {
    body: never;
    query: Record<string, never>;
    res: { uploadJob: UploadJobDTO | null };
  };

  // YouTube OAuth
  "GET /api/youtube/auth-url": {
    body: never;
    query: Record<string, never>;
    res: { authUrl: string; mockMode: boolean };
  };
  "GET /api/youtube/callback": {
    body: never;
    query: { code?: string; mock?: string };
    res: { message: string; account: YouTubeAccountDTO };
  };
  "GET /api/youtube/account": {
    body: never;
    query: Record<string, never>;
    res: { connected: boolean; account: YouTubeAccountDTO | null };
  };
  "DELETE /api/youtube/account": {
    body: never;
    query: Record<string, never>;
    res: { message: string };
  };
};

