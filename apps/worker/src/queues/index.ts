import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { config } from "../config/index.js";
import { QueueNames } from "@youtube-short/shared";

export const redisConnection = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export const queues = {
  download: new Queue(QueueNames.DOWNLOAD, { connection: redisConnection }),
  extractAudio: new Queue(QueueNames.EXTRACT_AUDIO, { connection: redisConnection }),
  transcribe: new Queue(QueueNames.TRANSCRIBE, { connection: redisConnection }),
  analyze: new Queue(QueueNames.ANALYZE, { connection: redisConnection }),
  render: new Queue(QueueNames.RENDER, { connection: redisConnection }),
  generateSubtitles: new Queue(QueueNames.GENERATE_SUBTITLES, { connection: redisConnection }),
  upload: new Queue(QueueNames.UPLOAD, { connection: redisConnection }),
  testJob: new Queue(QueueNames.TEST_JOB, { connection: redisConnection }),
};
