<div align="center">
  <a href="#readme">
    <img src="docs/images/banner.svg" alt="AI YouTube Shorts Generator Banner" width="100%" />
  </a>
  <br/><br/>
  <h3>Autonomous Video Repurposing Studio &bull; 100% Strict TypeScript Monorepo</h3>
  <p align="center">
    <b>Turn long videos into viral Shorts, automatically.</b><br/>
    Extract hook-optimized clips, generate dynamic karaoke captions, preview in 9:16, and publish directly to YouTube Shorts.
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/TypeScript-5.9%20%7C%206.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-19.2-61dafb?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/Vite-8.2-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Express-5.2-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/Prisma-5.22-2d3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-4169e1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <br/>
    <img src="https://img.shields.io/badge/Redis-7-dc382d?style=flat&logo=redis&logoColor=white" alt="Redis 7" />
    <img src="https://img.shields.io/badge/BullMQ-6.3-b81d24?style=flat&logo=bullmq&logoColor=white" alt="BullMQ" />
    <img src="https://img.shields.io/badge/FFmpeg-Ready-007808?style=flat&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
    <img src="https://img.shields.io/badge/Docker-Compose-2496ed?style=flat&logo=docker&logoColor=white" alt="Docker" />
    <img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat" alt="MIT License" />
    <img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat" alt="PRs Welcome" />
  </p>

  <p align="center">
    <a href="#demo"><strong>Explore Demo</strong></a> &bull;
    <a href="#features"><strong>Features</strong></a> &bull;
    <a href="#quick-start"><strong>Quick Start</strong></a> &bull;
    <a href="#api-reference"><strong>API Reference</strong></a> &bull;
    <a href="docs/ARCHITECTURE.md"><strong>Architecture</strong></a> &bull;
    <a href="#contributing"><strong>Contributing</strong></a>
  </p>
</div>

---

## Demo

<div align="center">
  <img src="docs/images/demo.gif" alt="AI YouTube Shorts Generator Walkthrough Demo" width="800" />
  <p><em>Autonomous pipeline: Video URL submission &rarr; Whisper transcription &rarr; AI Hook scoring &rarr; Subtitle styling &rarr; 9:16 Render &rarr; YouTube publishing.</em></p>
  <p><sub>If the animated preview fails to render, view the full high-resolution captures in the <a href="#screenshots-gallery">Screenshots Gallery</a>.</sub></p>
</div>

---

<details>
<summary><strong>Table of Contents</strong> (Click to expand)</summary>

1. [What is this?](#what-is-this)
2. [Features](#features)
3. [Screenshots Gallery](#screenshots-gallery)
4. [How It Works](#how-it-works)
5. [Tech Stack](#tech-stack)
6. [Architecture](#architecture)
7. [Prerequisites](#prerequisites)
8. [Installation & Quick Start](#quick-start)
9. [Environment Variables](#environment-variables)
10. [Getting API Credentials](#getting-api-credentials)
11. [Usage Guide](#usage-guide)
12. [API Reference](#api-reference)
13. [NPM Scripts Reference](#scripts-reference)
14. [Project Structure](#project-structure)
15. [Security & Compliance](#security--compliance)
16. [Testing & Quality Assurance](#testing--quality-assurance)
17. [Troubleshooting FAQ](#troubleshooting-faq)
18. [Roadmap](#roadmap)
19. [Contributing](#contributing)
20. [License](#license)
21. [Acknowledgements](#acknowledgements)

</details>

---

## What is this?

**AI YouTube Shorts Generator** is an end-to-end, production-grade video repurposing platform that transforms long-form YouTube videos, podcasts, interviews, and keynote presentations into high-retention 9:16 vertical Shorts. 

Built as a strict 100% TypeScript monorepo, it automates the entire media production pipeline: extracting clean audio, generating word-level timestamped transcripts with Whisper, analyzing candidate moments against 9 virality dimensions via LLaMA 3.3 70B, burning dynamic karaoke-style subtitles, and uploading directly to YouTube with automated metadata and hashtag optimization.

### Before & After

| Manual Video Editing Workflow | AI YouTube Shorts Generator |
|---|---|
| ⏳ **3 to 5 hours** scrub time per long video | ⚡ **Under 3 minutes** autonomous pipeline |
| ✂️ Manual clipping, re-framing & 9:16 keyframing | 🎯 AI automated candidate extraction & center crop |
| ✍️ Manual transcription and subtitle syncing | 🎙️ Word-level Whisper timestamps & ASS karaoke highlights |
| 🤹 Multiple separate video editors and tools | 📱 Unified web studio: review, edit, trim, and publish |
| 📤 Manual export, phone transfer, and manual upload | 🚀 Direct OAuth 2.0 YouTube Data API v3 publishing |

---

## Features

### 🎯 AI Hook & Virality Scoring
- **9-Factor Evaluation:** Rates every clip candidate on Hook Strength, Retention Potential, Standalone Context, Information Density, Entertainment Value, Emotional Impact, Curiosity/Surprise, Clarity, and Completeness.
- **Explainable Reasoning:** Displays LLM rationale explaining why each moment hooks viewers in the first 3 seconds.
- **Automated Metadata:** Generates contextual viral titles, descriptions, and high-CTR hashtags (`#Shorts`, `#viral`).

### 🎨 Dynamic Karaoke Subtitles
- **Word-Level Highlighting:** Generates styled `.ass` and `.srt` subtitle tracks with frame-accurate word highlights as spoken.
- **Multiple Creator Presets:** Choose from Hormozi Bold, Neon Pop, Clean Modern, Minimal White, and Cyberpunk Yellow.
- **Live Preview:** Customize font family, font size, primary fill color, outline thickness, and screen positioning in real-time.

### 📱 Smart 9:16 Aspect Crop & FFmpeg Rendering
- **Automated Re-framing:** Transforms horizontal 16:9 1080p video into vertical 1080x1920 (9:16) format.
- **Hardware-Aware Rendering:** High-quality `libx264` video encoding and AAC audio mixing with configurable concurrency.
- **HTTP 206 Partial Streaming:** Stream raw source videos and rendered Shorts with zero latency directly in browser.

### 🚀 Direct YouTube Shorts Publishing
- **OAuth 2.0 Channel Integration:** Connect your YouTube channel via Google OAuth with encrypted credential storage.
- **Quota-Aware Publishing:** Built-in daily upload tracking respecting YouTube's 10,000 units/day quota allocation.
- **Approval Gate:** Mark drafts as approved before publishing to prevent unintended uploads.

### ⚡ Real-Time Pipeline Monitoring
- **Server-Sent Events (SSE):** Stream real-time stage progress directly to the browser via Redis Pub/Sub.
- **7-Stage Visual Stepper:** Watch jobs progress from download to render with animated stage-by-stage indicators.
- **Failure Recovery:** Re-queue, cancel, or retry failed jobs directly from the UI without database intervention.

### 🔒 Zero API Quota Developer Mode
- **Offline Mock Engine:** Set `YOUTUBE_MOCK_MODE=true` to test the full pipeline, candidate picking, editor, and upload simulation without consuming YouTube API quota or Groq tokens.
- **Idempotent Database Seeding:** Instant demo account pre-populated with processed videos, clip candidates, and subtitle tracks.

---

## Screenshots Gallery

<table width="100%">
  <tr>
    <td width="50%" align="center">
      <a href="docs/images/01-login.png">
        <img src="docs/images/01-login.png" alt="Login & Demo User Authentication" width="100%" />
      </a>
      <br/><b>1. Secure Session Authentication</b><br/>
      <sub>Redis-backed sessions with one-click Demo login</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/images/02-dashboard.png">
        <img src="docs/images/02-dashboard.png" alt="Studio Creator Dashboard" width="100%" />
      </a>
      <br/><b>2. Studio Creator Dashboard</b><br/>
      <sub>Realtime statistics, API quota tracker, and recent videos</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/images/03-submit-video.png">
        <img src="docs/images/03-submit-video.png" alt="Video Submission Form" width="100%" />
      </a>
      <br/><b>3. Video URL Submission</b><br/>
      <sub>Instant URL validation and mandatory copyright confirmation</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/images/04-pipeline-progress.png">
        <img src="docs/images/04-pipeline-progress.png" alt="Realtime Pipeline Stepper" width="100%" />
      </a>
      <br/><b>4. Realtime Pipeline Progress (SSE)</b><br/>
      <sub>Live stage tracker powered by Redis Pub/Sub events</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/images/05-candidates.png">
        <img src="docs/images/05-candidates.png" alt="AI Clip Candidates & Scores" width="100%" />
      </a>
      <br/><b>5. AI Clip Candidates Grid</b><br/>
      <sub>9 virality metrics, LLM hook reasoning, and one-click promote</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/images/06-short-editor.png">
        <img src="docs/images/06-short-editor.png" alt="Short Editor & 9:16 Preview" width="100%" />
      </a>
      <br/><b>6. 9:16 Short Editor & Timeline</b><br/>
      <sub>Vertical video player, trim sliders, and optimistic updates</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/images/07-subtitle-styles.png">
        <img src="docs/images/07-subtitle-styles.png" alt="Subtitle Style Customizer" width="100%" />
      </a>
      <br/><b>7. Dynamic Subtitle Styler</b><br/>
      <sub>Karaoke animation toggles, preset switcher, and typography</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/images/08-upload-publish.png">
        <img src="docs/images/08-upload-publish.png" alt="YouTube Shorts Publish Status" width="100%" />
      </a>
      <br/><b>8. YouTube Shorts Publisher</b><br/>
      <sub>Direct OAuth 2.0 dispatch with live status and direct link</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <a href="docs/images/09-mobile.png">
        <img src="docs/images/09-mobile.png" alt="Mobile Studio Dashboard View" width="45%" />
      </a>
      <br/><b>9. Responsive Mobile Experience</b><br/>
      <sub>Fully optimized responsive layout for monitoring and editing on mobile screens</sub>
    </td>
  </tr>
</table>

---

## How It Works

The platform operates as an asynchronous, distributed event-driven pipeline managed by **BullMQ** on top of **Redis**:

```mermaid
sequenceDiagram
    autonumber
    actor Creator as Creator (Web App)
    participant API as Express API Server
    participant Redis as Redis 7 (Queue + Pub/Sub)
    participant Worker as BullMQ Background Worker
    participant External as yt-dlp / FFmpeg / Groq
    participant DB as PostgreSQL 16 (Prisma)
    participant YouTube as YouTube Data API v3

    Creator->>API: POST /api/source-videos (URL + Ownership)
    API->>DB: Create SourceVideo (Status: QUEUED)
    API->>Redis: Enqueue Job (Queue: DOWNLOAD)
    API-->>Creator: 201 Created (SourceVideoDTO)
    Creator->>API: GET /api/source-videos/:id/events (Connect SSE)

    Worker->>Redis: Consume DOWNLOAD job
    Worker->>External: yt-dlp fetches video stream & metadata
    Worker->>DB: Update Video dimensions & duration
    Worker->>Redis: Enqueue Job (Queue: EXTRACT_AUDIO)
    Worker->>Redis: Publish SSE event ("DOWNLOADING" 100%)

    Worker->>Redis: Consume EXTRACT_AUDIO job
    Worker->>External: FFmpeg extracts 16kHz mono WAV
    Worker->>Redis: Enqueue Job (Queue: TRANSCRIBE)

    Worker->>Redis: Consume TRANSCRIBE job
    Worker->>External: Groq Whisper Large-v3 transcribes with word timestamps
    Worker->>DB: Persist Transcript & TranscriptSegments
    Worker->>Redis: Enqueue Job (Queue: ANALYZE)

    Worker->>Redis: Consume ANALYZE job
    Worker->>External: Groq LLaMA 3.3 70B evaluates 9 virality metrics
    Worker->>DB: Persist ranked ClipCandidates
    Worker->>DB: Status: READY_FOR_REVIEW
    Worker->>Redis: Publish SSE event ("COMPLETED")

    Creator->>API: POST /api/source-videos/:id/candidates/:candidateId/promote
    API->>DB: Create GeneratedShort & SubtitleTrack
    API->>Redis: Enqueue Job (Queue: GENERATE_SUBTITLES)

    Worker->>Redis: Consume GENERATE_SUBTITLES job
    Worker->>External: Generate ASS/SRT subtitles with karaoke tags
    Worker->>Redis: Enqueue Job (Queue: RENDER)

    Worker->>Redis: Consume RENDER job
    Worker->>External: FFmpeg crops 9:16 & burns ASS subtitles
    Worker->>DB: Update Short (Status: READY)

    Creator->>API: POST /api/shorts/:id/upload
    API->>Redis: Enqueue Job (Queue: UPLOAD)
    Worker->>Redis: Consume UPLOAD job
    Worker->>YouTube: Upload MP4 with OAuth 2.0 credentials
    Worker->>DB: Update UploadJob (Status: PUBLISHED)
    Worker->>Creator: Published to YouTube Shorts!
```

### The 7-Stage Pipeline

| Stage | Queue Name | Tool / Technology | Input | Output | Purpose |
|---|---|---|---|---|---|
| **1. Download** | `download` | `yt-dlp` | YouTube URL | Source MP4 (`./storage/source/`) | Fetches highest quality stream under 1080p |
| **2. Audio** | `extract-audio` | `ffmpeg` | Source MP4 | 16kHz Mono WAV (`./storage/audio/`) | Prepares optimized audio for speech recognition |
| **3. Transcribe** | `transcribe` | Groq Whisper Large-v3 | 16kHz WAV | Timestamped Transcript & Segments | Generates word-level timestamps for captions |
| **4. Analyze** | `analyze` | Groq LLaMA 3.3 70B | Transcript JSON | 3-5 Scored `ClipCandidate` records | Analyzes narrative flow, hooks, and punchlines |
| **5. Subtitles** | `generate-subtitles` | Custom ASS Generator | StyleConfig + Segments | Styled `.ass` & `.srt` files | Builds frame-accurate karaoke word highlights |
| **6. Render** | `render` | `ffmpeg` (libx264) | Source MP4 + ASS | Vertical 1080x1920 MP4 (`./storage/shorts/`) | Crops center 9:16 and burns subtitles |
| **7. Upload** | `upload` | YouTube Data API v3 | Rendered MP4 + Metadata | Published YouTube Short URL | Dispatches authenticated upload with OAuth tokens |

---

## Tech Stack

| Layer | Technology | Version | Why Chosen |
|---|---|---|---|
| **Frontend Framework** | React | `19.2` | React Server-ready client, optimal performance with Framer Motion |
| **Build Tool** | Vite | `8.2` | Sub-second HMR and instant TypeScript module compilation |
| **Styling & Icons** | Tailwind CSS & Lucide | `4.3` / `1.64` | Native CSS variables, lightning-fast compilation, accessible icons |
| **Server State** | TanStack Query | `5.105` | Auto-caching, optimistic UI mutations, and periodic polling |
| **Backend Framework** | Express | `5.2` | Robust native async error handling, low overhead REST API |
| **Queue Broker** | BullMQ | `6.3` / `5.7` | Distributed task queues, concurrency limits, and retry backoff |
| **In-Memory Store** | Redis | `7` | Ultra-fast job broker, session cache, and SSE pub/sub fan-out |
| **Database & ORM** | PostgreSQL & Prisma | `16` / `5.22` | Type-safe schema migrations, relation indexing, and connection pooling |
| **AI Transcription** | Groq (Whisper Large-v3) | `1.6` | Sub-second audio transcription with word-level timestamps |
| **AI Virality Scoring** | Groq (LLaMA 3.3 70B) | `1.6` | High-reasoning structured JSON generation for candidate extraction |
| **Media Processing** | FFmpeg & yt-dlp | System | Industry-standard audio conversion, subtitle burning, and video scaling |
| **Type Validation** | Zod & TS Base | `3.25` / `5.9` | End-to-end type safety across API boundaries, contracts, and frontend |

---

## Architecture

The monorepo uses npm workspaces with strict TypeScript project references (`composite: true`) ensuring `packages/shared` compiles before dependent apps:

```mermaid
flowchart TD
    subgraph Clients["Clients"]
        Browser["Desktop & Mobile Browsers<br/>(React 19 / Vite 8 / Tailwind v4)"]
    end

    subgraph API["apps/api (Port 4000)"]
        Router["Express 5 Router<br/>(Zod Validation • Session Middleware)"]
        SSEHub["SSE Event Streamer<br/>(Redis Subscriptions)"]
        Streamer["Range Media Streamer<br/>(HTTP 206 Partial Content)"]
    end

    subgraph Worker["apps/worker"]
        QueueMgr["BullMQ Worker Dispatcher<br/>(7 Processing Stages)"]
        FFmpegSub["FFmpeg / yt-dlp ExecEngine"]
        GroqSub["Groq AI Client<br/>(Whisper + LLaMA 3.3)"]
    end

    subgraph Storage["Persistence Layer"]
        PG[("PostgreSQL 16 (Port 5433)<br/>Prisma Models")]
        RedisDB[("Redis 7 (Port 6379)<br/>Queues & Sessions")]
        FS[("Disk Storage (./storage)<br/>MP4 • WAV • ASS • JPEGs")]
    end

    Browser -->|HTTP REST & Cookies| Router
    Browser -->|Server-Sent Events| SSEHub
    Browser -->|HTTP 206 Streaming| Streamer

    Router -->|Prisma Client| PG
    Router -->|Queue Dispatch| RedisDB
    Streamer -->|Safe File Read| FS

    QueueMgr -->|Pop Jobs| RedisDB
    QueueMgr -->|Mutate Status| PG
    QueueMgr -->|Write Media| FS
    QueueMgr -->|Publish Progress| RedisDB
    RedisDB -.->|Pub/Sub Fan-out| SSEHub

    QueueMgr --> FFmpegSub
    QueueMgr --> GroqSub
```

For complete technical specifications, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

<details>
<summary><strong>Entity Relationship Diagram (10 Prisma Models)</strong> - Click to expand</summary>

```mermaid
erDiagram
    User ||--o{ YouTubeAccount : owns
    User ||--o{ SourceVideo : uploads
    SourceVideo ||--o{ ProcessingJob : tracks
    SourceVideo ||--o| Transcript : contains
    SourceVideo ||--o{ ClipCandidate : analyzes
    SourceVideo ||--o{ GeneratedShort : produces
    Transcript ||--o{ TranscriptSegment : breaks_into
    ClipCandidate ||--o| GeneratedShort : promotes_to
    GeneratedShort ||--o| SubtitleTrack : styles
    GeneratedShort ||--o{ UploadJob : publishes
    YouTubeAccount ||--o{ UploadJob : authorizes

    User {
        string id PK
        string email UK
        string passwordHash
        Role role
        datetime createdAt
        datetime updatedAt
    }

    YouTubeAccount {
        string id PK
        string userId FK
        string channelId UK
        string channelTitle
        string encryptedAccessToken
        string encryptedRefreshToken
        boolean isConnected
        boolean needsReauth
        datetime createdAt
    }

    SourceVideo {
        string id PK
        string userId FK
        string youtubeUrl
        string youtubeVideoId UK
        string title
        float duration
        int width
        int height
        boolean ownershipConfirmed
        string storagePath
        string audioStoragePath
        ProcessingStatus status
        datetime deletedAt
        datetime createdAt
    }

    Transcript {
        string id PK
        string sourceVideoId FK,UK
        string language
        json rawResponse
        datetime createdAt
    }

    TranscriptSegment {
        string id PK
        string transcriptId FK
        int orderIndex
        float startTime
        float endTime
        string text
        json words
        datetime createdAt
    }

    ProcessingJob {
        string id PK
        string sourceVideoId FK
        ProcessingStatus status
        string currentStage
        int progress
        json stageMetadata
        string error
        string errorCode
        int retryCount
        datetime createdAt
    }

    ClipCandidate {
        string id PK
        string sourceVideoId FK
        float startTime
        float endTime
        string transcriptText
        string reasoning
        float hookStrength
        float retentionPotential
        float standaloneContext
        float informationDensity
        float entertainmentValue
        float emotionalImpact
        float curiositySurprise
        float clarity
        float completeness
        float overallScore
        boolean selected
        datetime createdAt
    }

    GeneratedShort {
        string id PK
        string sourceVideoId FK
        string clipCandidateId FK,UK
        string title
        string description
        string[] hashtags
        float startTime
        float endTime
        string storagePath
        string thumbnailPath
        ShortStatus status
        boolean renderIsStale
        int version
        datetime deletedAt
        datetime createdAt
    }

    SubtitleTrack {
        string id PK
        string generatedShortId FK,UK
        json styleConfig
        string srtPath
        string assPath
        datetime createdAt
    }

    UploadJob {
        string id PK
        string generatedShortId FK
        string youtubeAccountId FK
        UploadStatus status
        string youtubeVideoId
        string youtubeUrl
        string error
        int retryCount
        datetime createdAt
    }
```

</details>

---

## Prerequisites

Before setting up the project, make sure you have the following installed on your machine:

1. **Node.js:** `v20.0.0` or higher (recommended: Node.js 22 LTS or 26)
2. **npm:** `v10.0.0` or higher
3. **Docker & Docker Compose:** For running PostgreSQL 16 and Redis 7
4. **FFmpeg & ffprobe:** For audio extraction, 9:16 video scaling, and subtitle burning
5. **yt-dlp:** For fetching YouTube video streams and metadata

### Installing FFmpeg & yt-dlp by OS

#### macOS (Homebrew)
```bash
brew install ffmpeg yt-dlp
```

#### Windows (winget or chocolatey)
```powershell
# Using winget (Recommended)
winget install Gyan.FFmpeg yt-dlp.yt-dlp

# Or using Chocolatey
choco install ffmpeg yt-dlp
```

#### Linux (Debian / Ubuntu)
```bash
sudo apt-get update
sudo apt-get install -y ffmpeg yt-dlp
```

Verify the installations:
```bash
ffmpeg -version
yt-dlp --version
```

---

## Quick Start

Follow these 9 steps to have the complete platform running locally:

### 1. Clone the repository
```bash
git clone https://github.com/your-username/ai-youtube-shorts-generator.git
cd ai-youtube-shorts-generator
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
Copy the example environment file:
```bash
# Bash
cp .env.example .env

# PowerShell
Copy-Item .env.example .env
```

> [!TIP]
> **Try it without API keys!** By default, `.env.example` has `YOUTUBE_MOCK_MODE="true"`. You can test the web app, UI, player, and mock publisher immediately without Google OAuth or Groq API keys!

### 4. Start PostgreSQL and Redis
Launch PostgreSQL 16 (mapped to port `5433`) and Redis 7 (port `6379`) via Docker Compose:
```bash
docker compose up -d
```

### 5. Generate Prisma Client & Run Migrations
Synchronize your database schema with the 10 Prisma models:
```bash
npx prisma generate
npx prisma db push
```

### 6. Seed the Database
Populate the database with a pre-configured demo user, connected YouTube account, and sample processed video:
```bash
npm run db:seed
```
*Seeded Demo Account: Email `demo@example.com` / Password `Password123!`*

### 7. Start the Monorepo
Launch the Express API, BullMQ Worker, and Vite React frontend concurrently:
```bash
npm run dev
```

### 8. Access the Applications
Open your browser and navigate to:
- **Web Studio (Frontend):** [http://localhost:5173](http://localhost:5173)
- **API Server & Health:** [http://localhost:4000/api/health](http://localhost:4000/api/health)
- **Interactive Swagger Docs:** [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

### 9. Sign In & Explore
Log in using the seed account:
- **Email:** `demo@example.com`
- **Password:** `Password123!` (or click the **"Quick Demo Login"** button on the sign-in screen)

---

## Environment Variables

All services share a centralized `.env` file at the repository root. Here is the verified configuration:

| Variable | Description | Default / Example Value |
|---|---|---|
| `NODE_ENV` | Application runtime environment | `development` |
| `DATABASE_URL` | PostgreSQL connection string (Docker port `5433`) | `postgresql://dev:dev@localhost:5433/youtubeshorts?schema=public` |
| `REDIS_URL` | Redis broker and session cache | `redis://localhost:6379` |
| `PORT` | API Server listening port | `4000` |
| `SESSION_SECRET` | Secret key for signing Redis session cookies (min 32 chars) | `super-secret-session-key-dev-only-min32chars!` |
| `WEB_ORIGIN` | Allowed CORS origin for frontend client | `http://localhost:5173` |
| `MEDIA_ROOT` | Relative or absolute path for media files on disk | `./storage` |
| `PRISMA_LOG_QUERIES` | Output verbose Prisma query logs to console | `false` |
| `GROQ_API_KEY` | Groq Cloud API key for Whisper and LLaMA 3.3 | `gsk_your_groq_api_key_here` |
| `GROQ_CONCURRENCY` | Maximum concurrent requests to Groq Cloud API | `2` |
| `FFMPEG_CONCURRENCY` | Maximum concurrent FFmpeg encoding jobs | `2` |
| `TOKEN_ENCRYPTION_KEY`| 32-character AES secret key for encrypting OAuth tokens | `a-32-char-random-key-for-dev-use!` |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Client ID for YouTube Data API v3 | `your_client_id.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET`| Google OAuth 2.0 Client Secret | `your_client_secret` |
| `GOOGLE_REDIRECT_URI` | Authorized OAuth 2.0 callback URL | `http://localhost:4000/api/youtube/callback` |
| `YOUTUBE_MOCK_MODE` | Enable offline mock publisher without quota usage | `true` |
| `VITE_API_URL` | API server URL consumed by Vite frontend | `http://localhost:4000` |
| `VITE_APP_TITLE` | Application branding title in browser tab | `ShortsGen Studio` |

### Generating Cryptographic Secrets
To generate secure random 32-byte strings for `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Getting API Credentials

### 1. Groq Cloud API Key (Whisper & LLaMA 3.3)
1. Navigate to [Groq Cloud Console](https://console.groq.com/).
2. Create an account or sign in.
3. In the left navigation, click **API Keys** &rarr; **Create API Key**.
4. Copy the key (starts with `gsk_...`) and update your `.env`:
   ```bash
   GROQ_API_KEY="gsk_your_real_groq_api_key_here"
   ```

### 2. Google OAuth 2.0 & YouTube Data API v3
*(Optional if `YOUTUBE_MOCK_MODE="true"`)*
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project: `AI-Shorts-Studio`.
3. In **APIs & Services** &rarr; **Library**, search for **YouTube Data API v3** and click **Enable**.
4. Configure your **OAuth Consent Screen**:
   - User Type: **External**
   - App Name: `AI Shorts Generator`
   - Scopes: Add `https://www.googleapis.com/auth/youtube.upload`
   - Test Users: Add your personal Google account email address.
5. In **Credentials**, click **Create Credentials** &rarr; **OAuth Client ID**:
   - Application Type: **Web Application**
   - Name: `AI Shorts Generator Web Client`
   - **Authorized JavaScript Origins:**
     - `http://localhost:5173`
     - `http://localhost:4000`
   - **Authorized Redirect URIs:**
     - `http://localhost:5173/oauth/callback`
     - `http://localhost:4000/api/youtube/callback`
6. Copy the **Client ID** and **Client Secret** into your `.env`:
   ```bash
   GOOGLE_CLIENT_ID="your_real_id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your_real_client_secret"
   YOUTUBE_MOCK_MODE="false"
   ```

---

## Usage Guide

### Step 1: Authentication & Demo Login
Navigate to `http://localhost:5173/login`. You can register a new account or click **"Quick Demo Login"** to enter the seeded studio with pre-loaded assets.

![Step 1 - Login Screen](docs/images/01-login.png)

### Step 2: Dashboard Overview
The Creator Dashboard displays your active processing queue, total generated shorts, publishing quotas, and connected YouTube channels.

![Step 2 - Studio Dashboard](docs/images/02-dashboard.png)

### Step 3: Submit Video & Confirm Ownership
Click **"New Video"** or navigate to `http://localhost:5173/submit`. Paste any public YouTube URL. Check the **mandatory copyright confirmation** confirming you own or have permission to repurpose this content.

![Step 3 - Video Submission](docs/images/03-submit-video.png)

### Step 4: Real-Time Pipeline Tracking
Once submitted, you are redirected to the Realtime Tracker. Watch BullMQ and Redis advance the 7 stages with live progress bars and error logs.

![Step 4 - Pipeline Progress](docs/images/04-pipeline-progress.png)

### Step 5: Review AI Clip Candidates
Once transcription and analysis complete, inspect the candidates generated by LLaMA 3.3. View the 9 virality ratings and read the AI's explanation for why each clip hooks viewers. Click **"Promote to Short"** on your preferred clip.

![Step 5 - AI Candidates](docs/images/05-candidates.png)

### Step 6: 9:16 Short Video Editor
The editor presents a 9:16 vertical player with HTTP 206 byte-range seeking. Adjust the trim start and end times, refine the generated title and hashtags, and click **"Re-render Preview"** to re-encode on the fly.

![Step 6 - Short Editor](docs/images/06-short-editor.png)

### Step 7: Subtitle Presets & Styling
Switch between typography presets (Hormozi, Neon, Clean Modern). Toggle animated karaoke word highlighting, adjust font sizing, and preview captions in real time.

![Step 7 - Subtitle Customizer](docs/images/07-subtitle-styles.png)

### Step 8: Approve & Publish to YouTube
When satisfied with your Short, toggle **"Approve Short"** to unlock publishing. Click **"Publish to YouTube Shorts"** to queue the upload job to YouTube's Data API.

![Step 8 - YouTube Publish](docs/images/08-upload-publish.png)

### Step 9: Mobile Studio Management
Review analytics, candidate clips, and render progress directly from your smartphone or tablet with the fully responsive layout.

![Step 9 - Mobile View](docs/images/09-mobile.png)

---

## API Reference

The backend Express 5 API exposes a RESTful interface documented with OpenAPI v3. Interactive documentation is available at `http://localhost:4000/api/docs`.

### Core Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health/ready` | Public | Readiness probe (checks PostgreSQL & Redis connection) |
| `GET` | `/api/health/live` | Public | Liveness probe for orchestration containers |
| `GET` | `/api/docs` | Public | Interactive Swagger UI API documentation |
| `POST` | `/api/auth/register` | Public | Create new user account & set session cookie |
| `POST` | `/api/auth/login` | Public | Authenticate user & set Redis session cookie |
| `POST` | `/api/auth/logout` | Session | Destroy session & invalidate cookie |
| `GET` | `/api/auth/me` | Session | Retrieve current authenticated user profile |
| `GET` | `/api/dashboard/stats` | Session | Get studio summary counts and quota consumption |
| `GET` | `/api/subtitle-presets` | Public | List available subtitle presets (Hormozi, Neon, etc.) |
| `GET` | `/api/source-videos` | Session | List paginated user source videos with cursor pagination |
| `POST` | `/api/source-videos` | Session | Submit YouTube URL for pipeline ingestion |
| `GET` | `/api/source-videos/:id` | Session | Get source video details and processing jobs |
| `DELETE` | `/api/source-videos/:id` | Session | Soft-delete source video and associated shorts |
| `POST` | `/api/source-videos/:id/jobs/:jobId/retry` | Session | Re-queue and retry a failed pipeline job |
| `POST` | `/api/source-videos/:id/jobs/:jobId/cancel` | Session | Abort in-flight pipeline processing |
| `GET` | `/api/source-videos/:id/transcript` | Session | Retrieve word-level timestamped transcript |
| `GET` | `/api/source-videos/:id/candidates` | Session | List all AI clip candidates ranked by score |
| `POST` | `/api/source-videos/:id/candidates/:candidateId/promote` | Session | Promote candidate into a Generated Short |
| `GET` | `/api/source-videos/:id/events` | Session | Real-time Server-Sent Events (SSE) progress stream |
| `GET` | `/api/shorts/:id` | Session | Fetch full Short details for editor |
| `PATCH`| `/api/shorts/:id` | Session | Update trim range, title, description, or subtitle style |
| `POST` | `/api/shorts/:id/render` | Session | Enqueue FFmpeg re-rendering with optimistic versioning |
| `POST` | `/api/shorts/:id/approve` | Session | Mark Short as approved for publishing |
| `POST` | `/api/shorts/:id/upload` | Session | Enqueue YouTube Data API v3 upload |
| `GET` | `/api/shorts/:id/upload-status` | Session | Poll YouTube upload status and published video ID |
| `GET` | `/api/media/shorts/:id/preview` | Session | Stream rendered Short MP4 (HTTP 206 Byte Ranges) |
| `GET` | `/api/media/source/:id/stream` | Session | Stream original source video MP4 |
| `GET` | `/api/youtube/auth-url` | Session | Generate Google OAuth authorization URL |
| `GET` | `/api/youtube/callback` | Session | Exchange OAuth code for encrypted tokens |
| `GET` | `/api/youtube/account` | Session | Get connected YouTube channel profile |
| `DELETE`| `/api/youtube/account` | Session | Disconnect YouTube channel integration |

### Copy-Paste cURL Example (Session Authenticated)

```bash
# 1. Login and save session cookie
curl -i -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"Password123!"}' \
  -c cookies.txt

# 2. Submit a new YouTube video for processing
curl -X POST http://localhost:4000/api/source-videos \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:5173" \
  -b cookies.txt \
  -d '{
    "youtubeUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "ownershipConfirmed": true
  }'

# 3. Retrieve Studio Analytics
curl -X GET http://localhost:4000/api/dashboard/stats -b cookies.txt
```

---

## Scripts Reference

All primary workflows are automated through npm scripts defined in the root `package.json`:

| Script | Command | Purpose |
|---|---|---|
| `npm run dev` | `concurrently ...` | Concurrently starts API (`:4000`), Worker, and Vite (`:5173`) |
| `npm run dev:web` | `npm run dev -w @youtube-short/web` | Starts only the Vite frontend dev server |
| `npm run dev:api` | `npm run dev -w @youtube-short/api` | Starts only the Express API with `tsx watch` |
| `npm run dev:worker` | `npm run dev -w @youtube-short/worker` | Starts only the BullMQ worker pipeline with `tsx watch` |
| `npm run build` | `npm run build --workspaces --if-present` | Compiles TypeScript across all packages & builds Vite bundles |
| `npm run typecheck`| `tsc -b` | Executes TypeScript strict project reference checks |
| `npm run lint` | `npm run lint --workspaces --if-present` | Runs oxlint across all monorepo workspaces |
| `npm test` | `npm run test --workspaces --if-present` | Executes Vitest unit & integration test suites |
| `npm run db:seed` | `tsx prisma/seed.ts` | Seeds database with demo account and sample processed video |
| `npm run docs:screenshots` | `tsx scripts/capture-screenshots.ts` | Captures and optimizes all 9 UI screenshots via Playwright |
| `npm run docs:demo` | `tsx scripts/record-demo.ts` | Records and encodes the 800px animated `demo.gif` |

---

## Project Structure

```
ai-youtube-shorts-generator/
├── apps/
│   ├── api/                          # Express 5 REST API Server (Port 4000)
│   │   ├── src/
│   │   │   ├── config/               # Zod-validated environment config
│   │   │   ├── jobs/                 # BullMQ queue producers
│   │   │   ├── middleware/           # Auth, ownership, rate limit, CORS, error handler
│   │   │   ├── routes/               # Modular Express routers (auth, videos, shorts, youtube, media)
│   │   │   ├── app.ts                # App initialization & middleware pipeline
│   │   │   └── index.ts              # Server bootstrap and graceful shutdown
│   │   └── package.json
│   ├── web/                          # React 19 + Vite 8 Client (Port 5173)
│   │   ├── src/
│   │   │   ├── components/           # Accessible UI primitives (Radix, Dialogs, Sliders)
│   │   │   ├── features/             # Feature modules (auth, dashboard, editor, pipeline, videos)
│   │   │   ├── lib/                  # TanStack Query client, API client, utilities
│   │   │   ├── App.tsx               # App routing and layout structure
│   │   │   └── main.tsx              # React DOM entry point
│   │   └── package.json
│   └── worker/                       # BullMQ Background Worker Pipeline
│       ├── src/
│       │   ├── processors/           # 7 Stage processors (download, audio, transcribe, analyze, render...)
│       │   ├── queues/               # Redis connection & BullMQ worker setup
│       │   └── index.ts              # Worker worker pool bootstrap
│       └── package.json
├── packages/
│   └── shared/                       # Contracts, Schemas, & Shared Types
│       ├── src/
│       │   ├── db.ts                 # Prisma Client singleton
│       │   ├── env.ts                # Zod schemas for app environments
│       │   ├── errors.ts             # Typed AppError hierarchy
│       │   ├── queues.ts             # Queue names and job payload types
│       │   └── schemas/              # Branded IDs, DTO schemas, and Zod contracts
│       └── package.json
├── prisma/
│   ├── schema.prisma                 # 10 Models, Enums, and Relations
│   └── seed.ts                       # Idempotent demo database seeder
├── scripts/
│   ├── capture-screenshots.ts        # Playwright automated screenshot generator
│   └── record-demo.ts                # Automated GIF demo recorder
├── docs/
│   ├── images/                       # Banner, logo, screenshots, and demo.gif
│   └── ARCHITECTURE.md               # Deep technical specifications & schema topology
├── docker-compose.yml                # PostgreSQL 16 & Redis 7 container orchestration
├── tsconfig.base.json                # Root strict TypeScript configuration
└── package.json                      # Workspaces root package configuration
```

---

## Security & Compliance

### 1. Ownership & Multi-Tenant Data Isolation
Every API mutation and query enforces strict row-level ownership. Users cannot inspect, edit, stream, or delete media, transcripts, or jobs belonging to another user. Enforced via central middleware `assertSourceVideoOwnership`, `assertShortOwnership`, and `assertYouTubeAccountOwnership`.

### 2. AES-256 Token Encryption at Rest
YouTube OAuth 2.0 access tokens and refresh tokens are encrypted using AES-256-CBC prior to storage in PostgreSQL, using the server-side `TOKEN_ENCRYPTION_KEY`. Tokens are never exposed in API DTO responses or client payloads.

### 3. Path Traversal Protection
All media streaming endpoints (`/api/media/*`) resolve paths against the validated `MEDIA_ROOT`. Relative path markers (`../`) and illegal directory transitions are rejected with HTTP 403 Forbidden.

### 4. Injection-Free Subprocess Execution
Media binaries (`ffmpeg`, `yt-dlp`) are executed strictly through `execFile` with isolated argument arrays, avoiding shell interpolation and command injection risks.

### 5. Rate Limiting & Denial of Service Protection
- Global API Rate Limiter: 100 requests per 15 minutes per IP.
- Auth Rate Limiter: 10 requests per 15 minutes to prevent credential brute-forcing.
- Heavy Action Limiter: Protects resource-heavy actions (rendering, video submission, upload dispatch).

### 6. Copyright & Legal Compliance
The platform mandates explicit copyright ownership affirmation (`ownershipConfirmed: true`) on every video submission. Users must attest that they possess the rights or appropriate licenses to repurpose and re-upload the target video.

---

## Testing & Quality Assurance

The codebase adheres to strict type checks and linting across all packages:

### Strict TypeScript Validation
Ensures zero compiler errors across all workspace packages:
```bash
npm run typecheck
```

### Fast Codebase Linting (oxlint)
Scans JavaScript and TypeScript syntax without overhead:
```bash
npm run lint
```

### Vitest Unit & Integration Tests
Runs test suites across API and Worker workspaces:
```bash
npm test
```

### End-to-End Asset Generation Tests
Re-generates all screenshots and demo GIF using Playwright against live running servers:
```bash
npm run docs:screenshots
npm run docs:demo
```

---

## Troubleshooting FAQ

<details>
<summary><strong>1. Database connection error (ECONNREFUSED on port 5433)</strong></summary>

**Cause:** The Docker PostgreSQL container is not running or another service is blocking port 5433.
**Fix:** Verify running containers with `docker ps`. If stopped, restart with:
```bash
docker compose up -d postgres
```
Verify `DATABASE_URL` in `.env` is pointing to `localhost:5433` (the host-mapped port), not `5432`.
</details>

<details>
<summary><strong>2. Redis connection refused / BullMQ workers do not pick up jobs</strong></summary>

**Cause:** Redis container is stopped or port 6379 is occupied.
**Fix:** Ensure Redis is active:
```bash
docker compose up -d redis
```
Test Redis ping using Docker:
```bash
docker compose exec redis redis-cli ping
# Should return: PONG
```
</details>

<details>
<summary><strong>3. "yt-dlp: command not found" or "ffmpeg: command not found"</strong></summary>

**Cause:** FFmpeg or yt-dlp binaries are not installed or not in your system's `PATH`.
**Fix:**
- **macOS:** `brew install ffmpeg yt-dlp`
- **Windows:** `winget install Gyan.FFmpeg yt-dlp.yt-dlp` (Restart your terminal after installation so new PATH variables take effect).
- **Linux:** `sudo apt-get install -y ffmpeg yt-dlp`
</details>

<details>
<summary><strong>4. Groq API 429 Too Many Requests</strong></summary>

**Cause:** You exceeded your Groq tier's requests-per-minute (RPM) or tokens-per-minute (TPM) limit.
**Fix:** Reduce concurrency in `.env`:
```bash
GROQ_CONCURRENCY=1
```
The BullMQ processor automatically implements exponential backoff retry logic.
</details>

<details>
<summary><strong>5. YouTube API Upload Error: "QuotaExceeded"</strong></summary>

**Cause:** Google grants a default daily quota of 10,000 units per project. A video upload operation costs 1,600 units, limiting unverified developer projects to approximately 6 video uploads per 24 hours.
**Fix:**
- Enable `YOUTUBE_MOCK_MODE="true"` in `.env` for unlimited local testing.
- For production use, request an API Quota Increase through Google Cloud Console &rarr; YouTube Data API &rarr; Quotas.
</details>

<details>
<summary><strong>6. Browser session cookie not persisting or 401 Unauthorized on refresh</strong></summary>

**Cause:** CORS origin mismatch or browser blocking third-party cookies.
**Fix:**
- Ensure `WEB_ORIGIN="http://localhost:5173"` in `.env` matches the exact URL and port of your Vite frontend.
- When testing on Chrome/Edge, ensure you access both frontend and API via `localhost` (not mixing `127.0.0.1` and `localhost`).
</details>

<details>
<summary><strong>7. Server-Sent Events (SSE) disconnected or buffering</strong></summary>

**Cause:** An intermediate proxy, VPN, or antivirus is buffering chunked responses.
**Fix:** The API sends `: heartbeat` keep-alive comments every 15 seconds and sets `X-Accel-Buffering: no`. If using Nginx as a reverse proxy, ensure `proxy_buffering off;` and `proxy_read_timeout 3600s;` are configured.
</details>

<details>
<summary><strong>8. Subtitle fonts not rendering or falling back to default Arial</strong></summary>

**Cause:** Custom fonts referenced in ASS styles (e.g., `Montserrat-Bold`) are not installed on the host OS.
**Fix:** FFmpeg automatically falls back to system fonts (Arial/Helvetica/DejaVu Sans). To install custom fonts on Linux, place `.ttf` or `.otf` files into `~/.fonts/` or `/usr/share/fonts/` and run `fc-cache -fv`.
</details>

---

## Roadmap

- [x] Monorepo architecture with npm workspaces and strict TypeScript project references
- [x] BullMQ 7-stage asynchronous video processing pipeline
- [x] Whisper Large-v3 word-level transcription via Groq Cloud
- [x] Multi-metric virality analysis and candidate hook scoring via LLaMA 3.3 70B
- [x] ASS dynamic karaoke subtitle generation with word highlights
- [x] FFmpeg 9:16 vertical video cropping and subtitle burning
- [x] Real-time pipeline monitoring via Server-Sent Events (SSE)
- [x] YouTube Data API v3 integration with AES-256 encrypted OAuth token storage
- [x] Offline mock publisher mode (`YOUTUBE_MOCK_MODE=true`)
- [ ] AI Smart Crop with speaker face-tracking and OpenCV active speaker detection
- [ ] Multi-speaker diarization for two-person podcast layouts (split-screen 9:16)
- [ ] Multi-platform publishing to TikTok, Instagram Reels, and YouTube Shorts
- [ ] Automated B-Roll overlay insertion using stock video APIs
- [ ] Webhook notifications for Slack, Discord, and Telegram on render completion

---

## Contributing

Contributions are welcomed! Follow these steps to contribute:

1. **Fork the Repository** on GitHub.
2. **Create a Feature Branch:**
   ```bash
   git checkout -b feature/amazing-feature
   ```
3. **Commit Your Changes:**
   ```bash
   git commit -m "feat: add amazing feature"
   ```
4. **Verify Quality Checks:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
5. **Push to Your Branch:**
   ```bash
   git push origin feature/amazing-feature
   ```
6. **Open a Pull Request** describing your changes and motivation.

---

## License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for full details.

---

## Acknowledgements

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) for YouTube stream extraction.
- [FFmpeg](https://ffmpeg.org/) for media encoding, scaling, and subtitle burning.
- [Groq](https://groq.com/) for LPU-accelerated Whisper and LLaMA 3.3 inference.
- [BullMQ](https://bullmq.io/) for task queue orchestration.
- [Prisma](https://www.prisma.io/) for database modeling and query generation.
- [Tailwind CSS](https://tailwindcss.com/) & [Radix UI](https://www.radix-ui.com/) for frontend components.
