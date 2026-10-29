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

const rawPrisma =
  global.__prismaRawClient ??
  new PrismaClient({
    log:
      process.env.PRISMA_LOG_QUERIES === "true"
        ? ["query", "warn", "error"]
        : ["warn", "error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prismaRawClient = rawPrisma;
}

export const prisma = global.__prismaClient ?? createExtendedClient(rawPrisma);

if (process.env.NODE_ENV !== "production") {
  global.__prismaClient = prisma;
}

export async function disconnectDb(): Promise<void> {
  await rawPrisma.$disconnect();
}

export * from "@prisma/client";
