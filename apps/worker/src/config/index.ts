import dotenv from "dotenv";
import path from "path";
import { workerEnvSchema, type WorkerEnv } from "@youtube-short/shared";

// Resolve .env from monorepo root
const envPath = path.resolve(process.cwd(), "..", "..", ".env");
dotenv.config({ path: envPath });
dotenv.config();

const parsed = workerEnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables for @youtube-short/worker:", parsed.error.format());
  process.exit(1);
}

export const config: WorkerEnv = parsed.data;
