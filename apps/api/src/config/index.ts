import dotenv from "dotenv";
import path from "path";
import { z } from "zod";

// Resolve .env from monorepo root — config → src → api → apps → root
const envPath = path.resolve(__dirname, '..', '..', '..', '..', '.env');
const result = dotenv.config({ path: envPath });
if (result.error) {
  console.warn(`⚠️  Could not load .env from ${envPath}:`, result.error.message);
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  SESSION_SECRET: z.string().default("super-secret-session-key-dev-only-min32chars"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  YOUTUBE_MOCK_MODE: z.preprocess((val) => val === "true" || val === true, z.boolean().default(true)),
  TOKEN_ENCRYPTION_KEY: z.string().min(32).default("a-32-char-random-key-for-dev-use!"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables for @youtube-short/api:", parsed.error.format());
  process.exit(1);
}

export const config = parsed.data;
