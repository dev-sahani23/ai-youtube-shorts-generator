# Engineering Decisions

## Phase 1: Architecture Setup
- **Monorepo Strategy:** Used `npm workspaces` as it is built-in and requires no additional global tools, lowering the barrier to entry.
- **Database / Cache:** Configured standard `postgres:16-alpine` and `redis:7-alpine` in `docker-compose.yml`.

## Phase 2: Backend Architecture & Implementation

### 1. Data Layer & Prisma
- **Prisma Version:** Pinned Prisma to LTS 5.14.x for standard relational PostgreSQL compatibility and direct connection string support.
- **Shared Singleton Client:** Centralized Prisma Client initialization in `@youtube-short/shared/db.ts` to prevent multiple connection pools between API and worker processes.
- **Canonical Model Naming:** Named models `User`, `YouTubeAccount`, `SourceVideo`, `Transcript`, `TranscriptSegment`, `ProcessingJob`, `ClipCandidate`, `GeneratedShort`, `SubtitleTrack`, `UploadJob` with cascading deletions where appropriate.

### 2. Authentication & Authorization
- **Session Auth:** Selected `express-session` backed by `connect-redis` (`RedisStore`) because Redis was already introduced for BullMQ. This provides seamless, stateful authentication without needing complex JWT token refresh/revocation schemes for this stage.
- **Ownership Verification:** Implemented explicit assert helpers (`assertSourceVideoOwnership`, `assertShortOwnership`, `assertYouTubeAccountOwnership`) to strictly verify that mutating and accessing resources is restricted to their respective owners.

### 3. Queue & Background Worker Design
- **Dedicated Queue Per Stage:** Structured BullMQ into independent queues (`download`, `extract-audio`, `transcribe`, `analyze`, `render`, `generate-subtitles`, `upload`, `test-job`). This allows tuning concurrency granularly (e.g. keeping Groq API concurrency lower to avoid 429 rate limits while running local FFmpeg rendering at higher concurrency).
- **Idempotency & Resumability:** Each job processor validates whether previous stage outputs (e.g., source file, extracted audio, transcript segments, rendered clip) exist on disk/DB before executing expensive operations.

### 4. Process Execution Security
- **No Shell Interpolation:** Constructed `processExec.ts` utilizing `child_process.execFile` with an array of arguments and `shell: false`, entirely eliminating shell command injection risks.
- **Storage Path Traversal Protection:** Normalized and sanitized relative keys against a configured base directory (`LocalDiskStorage`).

### 5. Subtitle & Rendering Pipeline
- **ASS & SRT Support:** Generated standard SRT for exports and styled ASS format for burning into video clips. Supported karaoke highlight tags (`\k`) for word-level timestamps when provided by Groq Whisper.
- **CropStrategy Seam:** Abstracted video cropping behind the `CropStrategy` interface and implemented `CenterCropStrategy` (scaling and cropping 16:9 into 1080x1920 9:16 vertical shorts).
- **YouTube Mock Mode:** Provided an environment flag (`YOUTUBE_MOCK_MODE`) that allows testing the entire pipeline (OAuth consent + resumable upload simulation) without consuming real YouTube API quotas.
