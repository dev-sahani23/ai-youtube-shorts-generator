import { PrismaClient } from "@prisma/client";
import { calculateCandidateOverallScore } from "./schemas.js";

declare global {
  // eslint-disable-next-line no-var
  var __prismaRawClient: PrismaClient | undefined;
  // eslint-disable-next-line no-var
  var __prismaClient: ReturnType<typeof createExtendedClient> | undefined;
}

function createExtendedClient(rawPrisma: PrismaClient) {
  return rawPrisma.$extends({
    name: "aiYoutubeShortsExtension",
    result: {
      clipCandidate: {
        overallScore: {
          needs: {
            hookStrength: true,
            retentionPotential: true,
            standaloneContext: true,
            informationDensity: true,
            curiositySurprise: true,
            emotionalImpact: true,
            entertainmentValue: true,
            clarity: true,
            completeness: true,
          },
          compute(candidate) {
            return calculateCandidateOverallScore({
              hookStrength: candidate.hookStrength,
              retentionPotential: candidate.retentionPotential,
              standaloneContext: candidate.standaloneContext,
              informationDensity: candidate.informationDensity,
              curiositySurprise: candidate.curiositySurprise,
              emotionalImpact: candidate.emotionalImpact,
              entertainmentValue: candidate.entertainmentValue,
              clarity: candidate.clarity,
              completeness: candidate.completeness,
            });
          },
        },
      },
      generatedShort: {
        durationMs: {
          needs: {
            startTime: true,
            endTime: true,
          },
          compute(short) {
            return Math.max(0, Math.round((short.endTime - short.startTime) * 1000));
          },
        },
      },
    },
  });
}

const isNode =
  typeof process !== "undefined" &&
  process.versions != null &&
  process.versions.node != null &&
  typeof window === "undefined";

const g = typeof globalThis !== "undefined" ? (globalThis as any) : {};

const rawPrisma: PrismaClient = isNode
  ? g.__prismaRawClient ??
    new PrismaClient({
      log:
        process.env.PRISMA_LOG_QUERIES === "true"
          ? ["query", "warn", "error"]
          : ["warn", "error"],
    })
  : (null as unknown as PrismaClient);

if (isNode && process.env.NODE_ENV !== "production") {
  g.__prismaRawClient = rawPrisma;
}

export const prisma = isNode
  ? g.__prismaClient ?? createExtendedClient(rawPrisma)
  : (null as unknown as ReturnType<typeof createExtendedClient>);

if (isNode && process.env.NODE_ENV !== "production") {
  g.__prismaClient = prisma;
}

export async function disconnectDb(): Promise<void> {
  if (rawPrisma && typeof rawPrisma.$disconnect === "function") {
    await rawPrisma.$disconnect();
  }
}

export { PrismaClient } from "@prisma/client";
export type {
  User,
  SourceVideo,
  GeneratedShort,
  ClipCandidate,
  ProcessingJob,
  UploadJob,
  YouTubeAccount,
  SubtitleTrack,
  Transcript,
  TranscriptSegment,
  Prisma,
} from "@prisma/client";
