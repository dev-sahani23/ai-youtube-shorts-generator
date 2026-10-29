import dotenv from "dotenv";
import path from "path";
import { apiEnvSchema, type ApiEnv } from "@youtube-short/shared";

// Resolve .env from monorepo root
const envPath = path.resolve(process.cwd(), "..", "..", ".env");
dotenv.config({ path: envPath });
dotenv.config(); // fallback to current dir if any

const parsed = apiEnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables for @youtube-short/api:", parsed.error.format());
  process.exit(1);
}

export const config: ApiEnv = parsed.data;
