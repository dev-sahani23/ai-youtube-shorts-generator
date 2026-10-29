import { z } from "zod";

export const apiEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters long"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  TOKEN_ENCRYPTION_KEY: z.string().min(32, "TOKEN_ENCRYPTION_KEY must be at least 32 characters long"),
  YOUTUBE_MOCK_MODE: z.preprocess((val) => val === "true" || val === true, z.boolean().default(true)),
  PRISMA_LOG_QUERIES: z.preprocess((val) => val === "true" || val === true, z.boolean().default(false)),
  MEDIA_ROOT: z.string().default("./storage"),
});
export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const workerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  GROQ_API_KEY: z.string().min(1, "GROQ_API_KEY is required"),
  GROQ_CONCURRENCY: z.coerce.number().int().min(1).default(2),
  FFMPEG_CONCURRENCY: z.coerce.number().int().min(1).default(4),
  STORAGE_BASE_DIR: z.string().default("./storage"),
  YOUTUBE_MOCK_MODE: z.preprocess((val) => val === "true" || val === true, z.boolean().default(true)),
  TOKEN_ENCRYPTION_KEY: z.string().min(32, "TOKEN_ENCRYPTION_KEY must be at least 32 characters long"),
  PRISMA_LOG_QUERIES: z.preprocess((val) => val === "true" || val === true, z.boolean().default(false)),
});
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export const webEnvSchema = z.object({
  VITE_API_URL: z.string().default("http://localhost:4000"),
  VITE_YOUTUBE_MOCK_MODE: z.preprocess((val) => val === "true" || val === true, z.boolean().default(true)),
});
export type WebEnv = z.infer<typeof webEnvSchema>;

