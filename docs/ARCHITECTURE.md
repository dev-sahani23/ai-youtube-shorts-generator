# System Architecture & Technical Specifications

This document provides a comprehensive technical breakdown of the **AI YouTube Shorts Generator** monorepo, detailing system topology, the 7-stage processing pipeline, queue mechanics, data models, and security boundaries.

---

## 1. High-Level System Topology

```mermaid
flowchart TD
    subgraph Client["Client Tier (Port 5173)"]
        Web["React 19 / Vite Web App<br/>(Tailwind v4 • TanStack Query • Radix)"]
    end

    subgraph API["API Tier (Port 4000)"]
        Express["Express 5 Server<br/>(Helmet • Redis Sessions • Zod DTOs)"]
        SSE["SSE Fan-out Manager<br/>(/api/source-videos/:id/events)"]
        Media["Range Streamer<br/>(HTTP 206 Partial Content)"]
    end

    subgraph Storage["State & Storage Tier"]
        PG[("PostgreSQL 16 (Port 5433)<br/>Prisma ORM (10 Models)")]
        Redis[("Redis 7 (Port 6379)<br/>Sessions • Cache • Pub/Sub")]
        Disk[("Local Media Root (./storage)<br/>Videos • WAV • SRT/ASS • Thumbnails")]
    end

    subgraph WorkerTier["Worker Tier (Background Queue)"]
        Worker["BullMQ Worker Process<br/>(Concurrency & Failure Resilience)"]
    end

    subgraph External["External Services & Binaries"]
        YTDLP["yt-dlp CLI<br/>(Stream Fetcher)"]
        FFMPEG["FFmpeg CLI<br/>(16kHz Audio • 9:16 Crop • Subtitles)"]
        Groq["Groq Cloud API<br/>(Whisper Large v3 • LLaMA 3.3 70B)"]
        YouTubeAPI["YouTube Data API v3<br/>(Resumable Video & Caption Upload)"]
    end

    Web -->|HTTP / Cookies| Express
    Web -->|EventSource| SSE
    Web -->|Byte-Range Stream| Media

    Express -->|Prisma Client| PG
    Express -->|Session Store & Queue Dispatch| Redis
    Media -->|Path-Traversal Safe Read| Disk

    Worker -->|Job Consumption| Redis
    Worker -->|State & Metadata Updates| PG
    Worker -->|Save Media Artifacts| Disk
    Worker -->|Publish Progress to Redis| Redis
    Redis -.->|Pub/Sub Fan-out| SSE

    Worker -->|Spawn Process| YTDLP
    Worker -->|Spawn Process| FFMPEG
    Worker -->|REST API| Groq
    Worker -->|OAuth2 Authorized REST| YouTubeAPI
```

---

## 2. 7-Stage Pipeline Lifecycle

The conversion from a raw long-form YouTube video into a vertical Short proceeds through 7 deterministic stages executed as an asynchronous BullMQ queue pipeline:

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Web as Web Studio
    participant API as Express API
    participant Queue as Redis (BullMQ)
    participant Worker as Background Worker
    participant External as Groq / FFmpeg / yt-dlp
    participant DB as PostgreSQL

    User->>Web: Submit YouTube URL & Confirm Ownership
    Web->>API: POST /api/source-videos
    API->>DB: Create SourceVideo (Status: SUBMITTED)
    API->>Queue: Enqueue DOWNLOAD Job
    API-->>Web: 201 Created (SourceVideoDTO)
    Web->>API: GET /api/source-videos/:id/events (Connect SSE)

    Worker->>Queue: Consume DOWNLOAD
    Worker->>DB: Status: DOWNLOADING
    Worker->>External: yt-dlp fetches best video & audio
    Worker->>Queue: Enqueue EXTRACT_AUDIO

    Worker->>Queue: Consume EXTRACT_AUDIO
    Worker->>DB: Status: EXTRACTING_AUDIO
    Worker->>External: FFmpeg extracts 16kHz Mono WAV
    Worker->>Queue: Enqueue TRANSCRIBE

    Worker->>Queue: Consume TRANSCRIBE
    Worker->>DB: Status: TRANSCRIBING
    Worker->>External: Groq Whisper Large v3 (Word Timestamps)
    Worker->>DB: Persist Transcript & TranscriptSegments
    Worker->>Queue: Enqueue ANALYZE

    Worker->>Queue: Consume ANALYZE
    Worker->>DB: Status: ANALYZING
    Worker->>External: LLaMA 3.3 evaluates 9 virality metrics
    Worker->>DB: Persist ClipCandidates & Draft GeneratedShort
    Worker->>Queue: Enqueue GENERATE_SUBTITLES

    Worker->>Queue: Consume GENERATE_SUBTITLES
    Worker->>DB: Status: GENERATING_SUBTITLES
    Worker->>External: Compile styled ASS & SRT subtitle tracks
    Worker->>Queue: Enqueue RENDER

    Worker->>Queue: Consume RENDER
    Worker->>DB: Status: RENDERING
    Worker->>External: FFmpeg crops 9:16 vertical & grabs thumbnail
    Worker->>DB: Status: READY_FOR_REVIEW
    Worker->>API: SSE Event: Done (Ready for review)
    API-->>Web: Emit "done" event

    User->>Web: Review & Edit in Short Editor
    User->>Web: Click "Publish to YouTube"
    Web->>API: POST /api/shorts/:id/upload
    API->>Queue: Enqueue UPLOAD
    Worker->>Queue: Consume UPLOAD
    Worker->>External: YouTube Resumable Upload + Subtitles
    Worker->>DB: ShortStatus: PUBLISHED
```

---

## 3. Worker Stages & Queue Mechanics

| Stage | Queue Name | Input | Output Artifact | Concurrency |
| :--- | :--- | :--- | :--- | :--- |
| **1. Download** | `download` | `sourceVideoId`, `youtubeUrl` | `./storage/videos/:id/source.mp4` | 2 |
| **2. Audio Extraction** | `extract-audio` | `sourceVideoId`, `videoPath` | `./storage/audio/:id/audio.wav` | `FFMPEG_CONCURRENCY` (2) |
| **3. Transcribe** | `transcribe` | `sourceVideoId`, `audioPath` | `Transcript` & segments in PostgreSQL | `GROQ_CONCURRENCY` (2) |
| **4. Analyze** | `analyze` | `sourceVideoId`, `transcriptId` | `ClipCandidate`s (9 scores) & initial draft Short | `GROQ_CONCURRENCY` (2) |
| **5. Subtitles** | `generate-subtitles` | `generatedShortId` | `./storage/shorts/:id/subtitles.{srt,ass}` | 4 |
| **6. Render** | `render` | `sourceVideoId`, `generatedShortId` | `./storage/shorts/:id/rendered.mp4` + `.jpg` thumb | `FFMPEG_CONCURRENCY` (2) |
| **7. Upload** | `upload` | `uploadJobId`, `generatedShortId` | `https://youtube.com/shorts/:videoId` | 2 |

---

## 4. Database Entity-Relationship Model

```mermaid
erDiagram
    User ||--o{ YouTubeAccount : owns
    User ||--o{ SourceVideo : submits
    SourceVideo ||--o| Transcript : generates
    Transcript ||--o{ TranscriptSegment : contains
    SourceVideo ||--o{ ProcessingJob : tracks
    SourceVideo ||--o{ ClipCandidate : analyzes
    ClipCandidate ||--o| GeneratedShort : seeds
    SourceVideo ||--o{ GeneratedShort : produces
    GeneratedShort ||--o| SubtitleTrack : styles
    GeneratedShort ||--o{ UploadJob : publishes
    YouTubeAccount ||--o{ UploadJob : authorizes

    User {
        String id PK
        String email UK
        String passwordHash
        Role role
        DateTime createdAt
        DateTime updatedAt
    }

    YouTubeAccount {
        String id PK
        String userId FK
        String channelId
        String channelTitle
        String encryptedAccessToken
        String encryptedRefreshToken
        Boolean needsReauth
        DateTime createdAt
    }

    SourceVideo {
        String id PK
        String userId FK
        String youtubeUrl
        String youtubeVideoId
        String title
        Float duration
        Int width
        Int height
        Boolean ownershipConfirmed
        ProcessingStatus status
        DateTime deletedAt
        DateTime createdAt
    }

    Transcript {
        String id PK
        String sourceVideoId FK
        String language
        Json rawResponse
        DateTime createdAt
    }

    TranscriptSegment {
        String id PK
        String transcriptId FK
        Int orderIndex
        Float startTime
        Float endTime
        String text
        Json words
    }

    ProcessingJob {
        String id PK
        String sourceVideoId FK
        ProcessingStatus status
        String currentStage
        Float progress
        String error
        Int retryCount
    }

    ClipCandidate {
        String id PK
        String sourceVideoId FK
        Float startTime
        Float endTime
        String transcriptText
        String reasoning
        Float hookStrength
        Float retentionPotential
        Float standaloneContext
        Float informationDensity
        Float entertainmentValue
        Float emotionalImpact
        Float curiositySurprise
        Float clarity
        Float completeness
        Float overallScore
        Int rank
        Boolean selected
    }

    GeneratedShort {
        String id PK
        String sourceVideoId FK
        String clipCandidateId FK
        String title
        String description
        String[] hashtags
        Float startTime
        Float endTime
        String storagePath
        String thumbnailPath
        ShortStatus status
        Boolean renderIsStale
        Int version
        DateTime deletedAt
    }

    SubtitleTrack {
        String id PK
        String generatedShortId FK
        Json styleConfig
        String srtPath
        String assPath
    }

    UploadJob {
        String id PK
        String generatedShortId FK
        String youtubeAccountId FK
        UploadStatus status
        String youtubeVideoId
        String youtubeUrl
        String error
        Int retryCount
    }
```

---

## 5. Security & Isolation Architecture

1. **Strict Ownership Scoping**: Every resource fetch verifies `where: { id, userId: req.user.id }`. If an unowned resource is requested, the API returns `404 Not Found` rather than `403 Forbidden` to prevent object enumeration or existence leaks.
2. **Encrypted OAuth Tokens**: YouTube OAuth2 access and refresh tokens are encrypted using **AES-256-GCM** before persistence. The encryption key (`TOKEN_ENCRYPTION_KEY`) is kept in process memory and never committed.
3. **Password Security**: Passwords are hashed with `bcrypt` (12 salt rounds). The global Prisma extension automatically omits `passwordHash` from query results to eliminate accidental serialization.
4. **Path Traversal Protection**: Media routes (`/api/media/*`) resolve requested files strictly inside `config.MEDIA_ROOT` (`./storage`). Any attempt to traverse above the base storage root triggers a `403 Path traversal violation`.
5. **CSRF & Cookie Protection**: Cookie sessions utilize `SameSite=Lax`, `httpOnly: true`, and mutating endpoints (`POST`, `PATCH`, `DELETE`) require a valid `Origin` header matching `WEB_ORIGIN` or an `X-Requested-With: XMLHttpRequest` header.
6. **Command Injection Mitigation**: Worker processes invoke `yt-dlp` and `ffmpeg` exclusively via Node.js `execFile` with explicit argument arrays, preventing shell interpolation and command injection.

