-- CreateEnum
CREATE TYPE "BoundaryType" AS ENUM ('SENTENCE', 'TOPIC_SHIFT', 'PAUSE', 'SCENE_CUT', 'MODEL_PICK');

-- CreateEnum
CREATE TYPE "SubtitleAnimation" AS ENUM ('NONE', 'FADE', 'POP', 'SLIDE_UP', 'TYPEWRITER', 'BOUNCE', 'KARAOKE_SWEEP');

-- CreateEnum
CREATE TYPE "ShortTransition" AS ENUM ('NONE', 'FADE', 'CROSSFADE', 'ZOOM_PUNCH');

-- AlterTable
ALTER TABLE "ClipCandidate" ADD COLUMN     "completenessScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "durationMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "endBoundary" "BoundaryType" NOT NULL DEFAULT 'SENTENCE',
ADD COLUMN     "endMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hookText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "predictedRetention" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "segments" JSONB,
ADD COLUMN     "selectionReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "startBoundary" "BoundaryType" NOT NULL DEFAULT 'SENTENCE',
ADD COLUMN     "startMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "topicSummary" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "GeneratedShort" ADD COLUMN     "durationMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hookOverlayText" TEXT,
ADD COLUMN     "needsRerender" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "transition" "ShortTransition" NOT NULL DEFAULT 'FADE',
ADD COLUMN     "trimSilence" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SubtitleTrack" ADD COLUMN     "animation" "SubtitleAnimation" NOT NULL DEFAULT 'KARAOKE_SWEEP',
ADD COLUMN     "chunkCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "chunks" JSONB,
ADD COLUMN     "emphasisWords" JSONB,
ADD COLUMN     "preset" TEXT NOT NULL DEFAULT 'karaoke-neon';

