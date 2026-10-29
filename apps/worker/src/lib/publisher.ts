import { Redis } from "ioredis";
import { type ProcessingStatus, type PipelineSseEvent } from "@youtube-short/shared";
import { config } from "../config/index.js";
import { logger } from "./logger.js";

const pubRedis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });

export type PipelineEventInput =
  | {
      readonly type: "stage";
      readonly stage: ProcessingStatus;
      readonly progress: number;
      readonly message?: string;
      readonly timestamp?: string;
    }
  | {
      readonly type: "progress";
      readonly stage: string;
      readonly progress: number;
      readonly message?: string;
      readonly timestamp?: string;
    }
  | {
      readonly type: "done";
      readonly message?: string;
      readonly timestamp?: string;
    }
  | {
      readonly type: "error";
      readonly error: string;
      readonly errorCode: string;
      readonly timestamp?: string;
    };

export async function publishPipelineEvent(
  sourceVideoId: string,
  event: PipelineEventInput
): Promise<void> {
  try {
    const channel = `job:${sourceVideoId}`;
    const fullEvent: PipelineSseEvent = {
      ...event,
      sourceVideoId,
      timestamp: event.timestamp ?? new Date().toISOString(),
    } as PipelineSseEvent;
    await pubRedis.publish(channel, JSON.stringify(fullEvent));
  } catch (err: unknown) {
    logger.warn({ err, sourceVideoId }, "Failed to publish pipeline event to Redis");
  }
}
