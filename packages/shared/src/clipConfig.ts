import { z } from "zod";

export const RankingWeightsSchema = z.object({
  hookStrength: z.number().default(0.25),
  retentionPotential: z.number().default(0.20),
  completeness: z.number().default(0.15),
  standaloneContext: z.number().default(0.10),
  curiositySurprise: z.number().default(0.10),
  informationDensity: z.number().default(0.05),
  entertainmentValue: z.number().default(0.05),
  emotionalImpact: z.number().default(0.05),
  clarity: z.number().default(0.05),
});

export type RankingWeights = z.infer<typeof RankingWeightsSchema>;

export const ClipConfigSchema = z.object({
  PAUSE_SPLIT_MS: z.coerce.number().int().positive().default(750),
  SNAP_TOLERANCE_MS: z.coerce.number().int().positive().default(1500),
  LEAD_IN_MS: z.coerce.number().int().nonnegative().default(150),
  TAIL_OUT_MS: z.coerce.number().int().nonnegative().default(350),
  MIN_SHORT_MS: z.coerce.number().int().positive().default(12_000),
  MAX_SHORT_MS: z.coerce.number().int().positive().default(60_000),
  MIN_COMPLETENESS: z.coerce.number().min(0).max(1).default(0.6),
  TOP_K: z.coerce.number().int().positive().default(5),
  RANKING_WEIGHTS: RankingWeightsSchema.default({
    hookStrength: 0.25,
    retentionPotential: 0.20,
    completeness: 0.15,
    standaloneContext: 0.10,
    curiositySurprise: 0.10,
    informationDensity: 0.05,
    entertainmentValue: 0.05,
    emotionalImpact: 0.05,
    clarity: 0.05,
  }),
});

export type ClipConfig = z.infer<typeof ClipConfigSchema>;

export const defaultClipConfig = {
  PAUSE_SPLIT_MS: 750,
  SNAP_TOLERANCE_MS: 1500,
  LEAD_IN_MS: 150,
  TAIL_OUT_MS: 350,
  MIN_SHORT_MS: 12_000,
  MAX_SHORT_MS: 60_000,
  MIN_COMPLETENESS: 0.6,
  TOP_K: 5,
  RANKING_WEIGHTS: {
    hookStrength: 0.25,
    retentionPotential: 0.20,
    completeness: 0.15,
    standaloneContext: 0.10,
    curiositySurprise: 0.10,
    informationDensity: 0.05,
    entertainmentValue: 0.05,
    emotionalImpact: 0.05,
    clarity: 0.05,
  },
} as const satisfies ClipConfig;

/**
 * Loads clip configuration from environment variables with defaults.
 */
export function getClipConfig(env: NodeJS.ProcessEnv = process.env): ClipConfig {
  const parsed = ClipConfigSchema.safeParse({
    PAUSE_SPLIT_MS: env.PAUSE_SPLIT_MS,
    SNAP_TOLERANCE_MS: env.SNAP_TOLERANCE_MS,
    LEAD_IN_MS: env.LEAD_IN_MS,
    TAIL_OUT_MS: env.TAIL_OUT_MS,
    MIN_SHORT_MS: env.MIN_SHORT_MS,
    MAX_SHORT_MS: env.MAX_SHORT_MS,
    MIN_COMPLETENESS: env.MIN_COMPLETENESS,
    TOP_K: env.TOP_K,
  });

  if (!parsed.success) {
    return defaultClipConfig;
  }

  return parsed.data;
}

export const clipConfig = getClipConfig();

