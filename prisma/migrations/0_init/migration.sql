-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "ProcessingStatus" AS ENUM ('QUEUED', 'DOWNLOADING', 'EXTRACTING_AUDIO', 'TRANSCRIBING', 'ANALYZING', 'SELECTING_CLIPS', 'RENDERING', 'GENERATING_SUBTITLES', 'READY_FOR_REVIEW', 'UPLOADING', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('PENDING', 'UPLOADING', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "ShortStatus" AS ENUM ('DRAFT', 'RENDERING', 'READY', 'APPROVED', 'REJECTED', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "YouTubeAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "channelTitle" TEXT,
    "encryptedAccessToken" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT,
    "tokenExpiry" TIMESTAMP(3),
    "scopes" TEXT[],
    "isConnected" BOOLEAN NOT NULL DEFAULT true,
    "needsReauth" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "YouTubeAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceVideo" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "youtubeUrl" TEXT NOT NULL,
    "youtubeVideoId" TEXT NOT NULL,
    "title" TEXT,
    "duration" DOUBLE PRECISION,
    "width" INTEGER,
    "height" INTEGER,
    "ownershipConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "storagePath" TEXT,
    "audioStoragePath" TEXT,
    "status" "ProcessingStatus" NOT NULL DEFAULT 'QUEUED',
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceVideo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transcript" (
    "id" TEXT NOT NULL,
    "sourceVideoId" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "rawResponse" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transcript_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TranscriptSegment" (
    "id" TEXT NOT NULL,
    "transcriptId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,
    "text" TEXT NOT NULL,
    "words" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TranscriptSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingJob" (
    "id" TEXT NOT NULL,
    "sourceVideoId" TEXT NOT NULL,
    "status" "ProcessingStatus" NOT NULL DEFAULT 'QUEUED',
    "currentStage" TEXT,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "stageMetadata" JSONB,
    "error" TEXT,
    "errorCode" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClipCandidate" (
    "id" TEXT NOT NULL,
    "sourceVideoId" TEXT NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,
    "transcriptText" TEXT NOT NULL,
    "reasoning" TEXT,
    "hookStrength" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "retentionPotential" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "standaloneContext" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "informationDensity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "entertainmentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "emotionalImpact" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "curiositySurprise" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "clarity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "completeness" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overallScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "selected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClipCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedShort" (
    "id" TEXT NOT NULL,
    "sourceVideoId" TEXT NOT NULL,
    "clipCandidateId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "hashtags" TEXT[],
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,
    "storagePath" TEXT,
    "thumbnailPath" TEXT,
    "status" "ShortStatus" NOT NULL DEFAULT 'DRAFT',
    "renderIsStale" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeneratedShort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubtitleTrack" (
    "id" TEXT NOT NULL,
    "generatedShortId" TEXT NOT NULL,
    "styleConfig" JSONB NOT NULL,
    "srtPath" TEXT,
    "assPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubtitleTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadJob" (
    "id" TEXT NOT NULL,
    "generatedShortId" TEXT NOT NULL,
    "youtubeAccountId" TEXT NOT NULL,
    "status" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "youtubeVideoId" TEXT,
    "youtubeUrl" TEXT,
    "error" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UploadJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "YouTubeAccount_userId_idx" ON "YouTubeAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "YouTubeAccount_userId_channelId_key" ON "YouTubeAccount"("userId", "channelId");

-- CreateIndex
CREATE INDEX "SourceVideo_userId_createdAt_idx" ON "SourceVideo"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SourceVideo_status_idx" ON "SourceVideo"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SourceVideo_youtubeVideoId_userId_key" ON "SourceVideo"("youtubeVideoId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Transcript_sourceVideoId_key" ON "Transcript"("sourceVideoId");

-- CreateIndex
CREATE INDEX "Transcript_sourceVideoId_idx" ON "Transcript"("sourceVideoId");

-- CreateIndex
CREATE INDEX "TranscriptSegment_transcriptId_orderIndex_idx" ON "TranscriptSegment"("transcriptId", "orderIndex");

-- CreateIndex
CREATE INDEX "TranscriptSegment_startTime_endTime_idx" ON "TranscriptSegment"("startTime", "endTime");

-- CreateIndex
CREATE INDEX "ProcessingJob_sourceVideoId_status_idx" ON "ProcessingJob"("sourceVideoId", "status");

-- CreateIndex
CREATE INDEX "ProcessingJob_status_idx" ON "ProcessingJob"("status");

-- CreateIndex
CREATE INDEX "ClipCandidate_sourceVideoId_overallScore_idx" ON "ClipCandidate"("sourceVideoId", "overallScore" DESC);

-- CreateIndex
CREATE INDEX "ClipCandidate_selected_idx" ON "ClipCandidate"("selected");

-- CreateIndex
CREATE UNIQUE INDEX "GeneratedShort_clipCandidateId_key" ON "GeneratedShort"("clipCandidateId");

-- CreateIndex
CREATE INDEX "GeneratedShort_sourceVideoId_status_idx" ON "GeneratedShort"("sourceVideoId", "status");

-- CreateIndex
CREATE INDEX "GeneratedShort_status_idx" ON "GeneratedShort"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SubtitleTrack_generatedShortId_key" ON "SubtitleTrack"("generatedShortId");

-- CreateIndex
CREATE INDEX "SubtitleTrack_generatedShortId_idx" ON "SubtitleTrack"("generatedShortId");

-- CreateIndex
CREATE INDEX "UploadJob_generatedShortId_idx" ON "UploadJob"("generatedShortId");

-- CreateIndex
CREATE INDEX "UploadJob_youtubeAccountId_idx" ON "UploadJob"("youtubeAccountId");

-- CreateIndex
CREATE INDEX "UploadJob_status_updatedAt_idx" ON "UploadJob"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "YouTubeAccount" ADD CONSTRAINT "YouTubeAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceVideo" ADD CONSTRAINT "SourceVideo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transcript" ADD CONSTRAINT "Transcript_sourceVideoId_fkey" FOREIGN KEY ("sourceVideoId") REFERENCES "SourceVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TranscriptSegment" ADD CONSTRAINT "TranscriptSegment_transcriptId_fkey" FOREIGN KEY ("transcriptId") REFERENCES "Transcript"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingJob" ADD CONSTRAINT "ProcessingJob_sourceVideoId_fkey" FOREIGN KEY ("sourceVideoId") REFERENCES "SourceVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClipCandidate" ADD CONSTRAINT "ClipCandidate_sourceVideoId_fkey" FOREIGN KEY ("sourceVideoId") REFERENCES "SourceVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedShort" ADD CONSTRAINT "GeneratedShort_sourceVideoId_fkey" FOREIGN KEY ("sourceVideoId") REFERENCES "SourceVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedShort" ADD CONSTRAINT "GeneratedShort_clipCandidateId_fkey" FOREIGN KEY ("clipCandidateId") REFERENCES "ClipCandidate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubtitleTrack" ADD CONSTRAINT "SubtitleTrack_generatedShortId_fkey" FOREIGN KEY ("generatedShortId") REFERENCES "GeneratedShort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadJob" ADD CONSTRAINT "UploadJob_generatedShortId_fkey" FOREIGN KEY ("generatedShortId") REFERENCES "GeneratedShort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadJob" ADD CONSTRAINT "UploadJob_youtubeAccountId_fkey" FOREIGN KEY ("youtubeAccountId") REFERENCES "YouTubeAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

