import { z } from "zod";

// ==========================================
// Branded IDs
// ==========================================
export type Brand<T, B extends string> = T & { readonly __brand: B };

export type UserId = Brand<string, "UserId">;
export type SourceVideoId = Brand<string, "SourceVideoId">;
export type ShortId = Brand<string, "ShortId">;
export type ClipCandidateId = Brand<string, "ClipCandidateId">;
export type ProcessingJobId = Brand<string, "ProcessingJobId">;
export type UploadJobId = Brand<string, "UploadJobId">;
export type YouTubeAccountId = Brand<string, "YouTubeAccountId">;
export type SubtitleTrackId = Brand<string, "SubtitleTrackId">;

export const zUserId = z.string().uuid().brand<"UserId">();
export const zSourceVideoId = z.string().uuid().brand<"SourceVideoId">();
export const zShortId = z.string().uuid().brand<"ShortId">();
export const zClipCandidateId = z.string().uuid().brand<"ClipCandidateId">();
export const zProcessingJobId = z.string().uuid().brand<"ProcessingJobId">();
export const zUploadJobId = z.string().uuid().brand<"UploadJobId">();
export const zYouTubeAccountId = z.string().uuid().brand<"YouTubeAccountId">();
export const zSubtitleTrackId = z.string().uuid().brand<"SubtitleTrackId">();

// ==========================================
// Branded Time Types
// ==========================================
export type Ms = number & { readonly __brand: "Ms" };

export function toMs(n: number): Ms {
  if (!Number.isFinite(n) || n < 0) {
    throw new TypeError(`Invalid millisecond timestamp: ${n}. Must be finite and non-negative.`);
  }
  return Math.round(n) as Ms;
}

export const zMs = z.number().nonnegative().refine(Number.isFinite, "Must be finite").transform((n) => toMs(n));

// ==========================================
// Discriminated State Unions
// ==========================================
export type ProcessingState =
  | { readonly status: "QUEUED"; readonly progress: 0 }
  | { readonly status: "DOWNLOADING"; readonly progress: number }
  | { readonly status: "EXTRACTING_AUDIO"; readonly progress: number }
  | { readonly status: "TRANSCRIBING"; readonly progress: number }
  | { readonly status: "ANALYZING"; readonly progress: number }
  | { readonly status: "SELECTING_CLIPS"; readonly progress: number }
  | { readonly status: "RENDERING"; readonly progress: number }
  | { readonly status: "GENERATING_SUBTITLES"; readonly progress: number }
  | { readonly status: "READY_FOR_REVIEW"; readonly progress: 100 }
  | { readonly status: "UPLOADING"; readonly progress: number }
  | { readonly status: "PUBLISHED"; readonly progress: 100; readonly youtubeUrl?: string }
  | { readonly status: "FAILED"; readonly error: string; readonly errorCode: string };

export type UploadState =
  | { readonly status: "PENDING" }
  | { readonly status: "UPLOADING"; readonly progress?: number }
  | { readonly status: "PUBLISHED"; readonly youtubeVideoId: string; readonly youtubeUrl: string }
  | { readonly status: "FAILED"; readonly error: string; readonly retryCount: number };

// ==========================================
// Exhaustive Match Helper
// ==========================================
export function assertNever(x: never): never {
  throw new Error(`Exhaustive check failed. Unhandled case: ${JSON.stringify(x)}`);
}

// ==========================================
// Result Type for Functional Error Handling
// ==========================================
export type Result<T, E = Error> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

