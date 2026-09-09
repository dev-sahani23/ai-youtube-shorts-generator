import dotenv from "dotenv";
import path from "path";
import { z } from "zod";

// Resolve .env from monorepo root — config → src → worker → apps → root
const envPath = path.resolve(__dirname, '..', '..', '..', '..', '.env');
const envResult = dotenv.config({ path: envPath });
if (envResult.error) {
  console.warn(`⚠️  Could not load .env from ${envPath}:`, envResult.error.message);
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().url().default("postgresql://dev:dev@localhost:5432/youtubeshorts?schema=public"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  GROQ_API_KEY: z.string().default("gsk_mock_groq_api_key_placeholder_for_dev"),
  GROQ_CONCURRENCY: z.coerce.number().default(2),
  FFMPEG_CONCURRENCY: z.coerce.number().default(4),
  STORAGE_BASE_DIR: z.string().default("./storage"),
  YOUTUBE_MOCK_MODE: z.preprocess((val) => val === "true" || val === true, z.boolean().default(true)),
  TOKEN_ENCRYPTION_KEY: z.string().min(32).default("a-32-char-random-key-for-dev-use!"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables for @youtube-short/worker:", parsed.error.format());
  process.exit(1);
}

export const config = parsed.data;
