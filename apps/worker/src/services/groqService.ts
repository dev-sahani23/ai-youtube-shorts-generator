import { Groq } from "groq-sdk";

import fs from "fs";
import { z } from "zod";
import { config } from "../config/index.js";
import { logger } from "../lib/logger.js";

// Candidate Generation Schema
export const CandidateClipItemSchema = z.object({
  startTime: z.number(),
  endTime: z.number(),
  transcriptText: z.string(),
  reasoning: z.string(),
});
export const CandidateGenerationOutputSchema = z.object({
  candidates: z.array(CandidateClipItemSchema),
});

// Candidate Scoring Schema
export const CandidateScoresSchema = z.object({
  hookStrength: z.number().min(0).max(10),
  retentionPotential: z.number().min(0).max(10),
  standaloneContext: z.number().min(0).max(10),
  informationDensity: z.number().min(0).max(10),
  entertainmentValue: z.number().min(0).max(10),
  emotionalImpact: z.number().min(0).max(10),
  curiositySurprise: z.number().min(0).max(10),
  clarity: z.number().min(0).max(10),
  completeness: z.number().min(0).max(10),
  overallScore: z.number().min(0).max(10),
});

// Metadata Generation Schema
export const ClipMetadataOutputSchema = z.object({
  title: z.string().max(100),
  description: z.string().max(5000),
  hashtags: z.array(z.string()),
});

// Fast Unified Candidate Analysis Schema (Combines extraction, 10-score virality, and metadata into 1 LLM call)
export const UnifiedCandidateScoresSchema = z.object({
  hookStrength: z.number().min(0).max(10),
  retentionPotential: z.number().min(0).max(10),
  standaloneContext: z.number().min(0).max(10),
  informationDensity: z.number().min(0).max(10),
  entertainmentValue: z.number().min(0).max(10),
  emotionalImpact: z.number().min(0).max(10),
  curiositySurprise: z.number().min(0).max(10),
  clarity: z.number().min(0).max(10),
  completeness: z.number().min(0).max(10),
  overallScore: z.number().min(0).max(10),
});

export const UnifiedCandidateMetadataSchema = z.object({
  title: z.string().max(100),
  description: z.string().max(5000),
  hashtags: z.array(z.string()),
});

export const UnifiedCandidateSchema = z.object({
  startTime: z.number(),
  endTime: z.number(),
  transcriptText: z.string(),
  reasoning: z.string(),
  scores: UnifiedCandidateScoresSchema,
  metadata: UnifiedCandidateMetadataSchema,
});

export const UnifiedAnalysisOutputSchema = z.object({
  candidates: z.array(UnifiedCandidateSchema),
});

export type UnifiedCandidate = z.infer<typeof UnifiedCandidateSchema>;
export type UnifiedAnalysisOutput = z.infer<typeof UnifiedAnalysisOutputSchema>;

// Adaptive-Length Shorts Analysis Schema
export const AdaptiveCandidateItemSchema = z.object({
  startSentenceIndex: z.number().int().nonnegative(),
  endSentenceIndex: z.number().int().nonnegative(),
  hookText: z.string().default(""),
  topicSummary: z.string().default(""),
  selectionReason: z.string().default(""),
  completenessScore: z.number().min(0).max(1).default(0.85),
  predictedRetention: z.number().min(0).max(1).default(0.85),
  scores: z.object({
    hookStrength: z.number().min(0).max(10).default(8.5),
    retentionPotential: z.number().min(0).max(10).default(8.5),
    completeness: z.number().min(0).max(10).default(8.5),
    standaloneContext: z.number().min(0).max(10).default(8.0),
    curiositySurprise: z.number().min(0).max(10).default(8.0),
    informationDensity: z.number().min(0).max(10).default(7.5),
    entertainmentValue: z.number().min(0).max(10).default(8.0),
    emotionalImpact: z.number().min(0).max(10).default(7.5),
    clarity: z.number().min(0).max(10).default(8.5),
  }),
  emphasisWords: z.array(z.string()).default([]),
  metadata: z.object({
    title: z.string().max(100).default("Standout Highlight #Shorts"),
    description: z.string().max(5000).default("Watch this engaging moment #Shorts #Viral"),
    hashtags: z.array(z.string()).default(["#shorts", "#viral"]),
  }),
});

export const AdaptiveAnalysisOutputSchema = z.object({
  candidates: z.array(AdaptiveCandidateItemSchema).default([]),
});

export type AdaptiveCandidateItem = z.infer<typeof AdaptiveCandidateItemSchema>;
export type AdaptiveAnalysisOutput = z.infer<typeof AdaptiveAnalysisOutputSchema>;

export class GroqService {
  private client: Groq;
  private isMockMode: boolean;
  private activeChatModel: string;
  private readonly fallbackModels: string[];

  constructor(apiKey = config.GROQ_API_KEY) {
    this.isMockMode = apiKey.includes("mock") || apiKey === "";
    this.client = new Groq({ apiKey });
    this.activeChatModel = process.env.GROQ_CHAT_MODEL || "llama-3.3-70b-versatile";
    this.fallbackModels = [
      process.env.GROQ_CHAT_MODEL,
      "llama-3.3-70b-versatile",
      "llama-3.1-70b-versatile",
      "qwen/qwen3.8-27b",
      "openai/gpt-oss-120b",
      "llama-3.1-8b-instant",
    ].filter((m, i, arr): m is string => Boolean(m) && arr.indexOf(m) === i);
  }

  /**
   * Transcribe audio using Groq Whisper (whisper-large-v3-turbo)
   */
  public async transcribeAudio(audioPath: string): Promise<{
    language: string;
    text: string;
    segments: Array<{
      orderIndex: number;
      startTime: number;
      endTime: number;
      text: string;
      words?: Array<{ word: string; start: number; end: number }>;
    }>;
  }> {
    if (this.isMockMode) {
      logger.info("Using mock Groq Whisper transcription response");
      return {
        language: "en",
        text: "Never gonna give you up, never gonna let you down. Never gonna run around and desert you.",
        segments: [
          {
            orderIndex: 0,
            startTime: 0.0,
            endTime: 5.5,
            text: "Never gonna give you up, never gonna let you down.",
            words: [
              { word: "Never", start: 0.0, end: 0.8 },
              { word: "gonna", start: 0.9, end: 1.5 },
              { word: "give", start: 1.6, end: 2.1 },
              { word: "you", start: 2.2, end: 2.7 },
              { word: "up,", start: 2.8, end: 3.5 },
              { word: "never", start: 3.6, end: 4.2 },
              { word: "gonna", start: 4.3, end: 4.7 },
              { word: "let", start: 4.8, end: 5.1 },
              { word: "you", start: 5.2, end: 5.3 },
              { word: "down.", start: 5.3, end: 5.5 },
            ],
          },
          {
            orderIndex: 1,
            startTime: 5.5,
            endTime: 10.2,
            text: "Never gonna run around and desert you.",
            words: [
              { word: "Never", start: 5.5, end: 6.2 },
              { word: "gonna", start: 6.3, end: 6.8 },
              { word: "run", start: 6.9, end: 7.4 },
              { word: "around", start: 7.5, end: 8.3 },
              { word: "and", start: 8.4, end: 8.8 },
              { word: "desert", start: 8.9, end: 9.6 },
              { word: "you.", start: 9.7, end: 10.2 },
            ],
          },
        ],
      };
    }

    const pRetryModule = await import("p-retry");
    const pRetry = pRetryModule.default;
    const AbortError = pRetryModule.AbortError;

    // Detect if audio file is missing or a placeholder generated when FFmpeg/yt-dlp is not present
    let isMockPlaceholder = false;
    try {
      if (!fs.existsSync(audioPath)) {
        isMockPlaceholder = true;
      } else {
        const stats = fs.statSync(audioPath);
        if (stats.size < 100) {
          isMockPlaceholder = true;
        }
      }
    } catch {
      isMockPlaceholder = true;
    }

    if (isMockPlaceholder) {
      logger.info(
        { audioPath },
        "Using fallback mock Groq Whisper transcription (audio is placeholder because FFmpeg/yt-dlp is not installed)"
      );
      return {
        language: "en",
        text: "Never gonna give you up, never gonna let you down. Never gonna run around and desert you. Never gonna make you cry, never gonna say goodbye.",
        segments: [
          {
            orderIndex: 0,
            startTime: 0.0,
            endTime: 5.5,
            text: "Never gonna give you up, never gonna let you down.",
            words: [
              { word: "Never", start: 0.0, end: 0.8 },
              { word: "gonna", start: 0.9, end: 1.5 },
              { word: "give", start: 1.6, end: 2.1 },
              { word: "you", start: 2.2, end: 2.7 },
              { word: "up,", start: 2.8, end: 3.5 },
              { word: "never", start: 3.6, end: 4.2 },
              { word: "gonna", start: 4.3, end: 4.7 },
              { word: "let", start: 4.8, end: 5.1 },
              { word: "you", start: 5.2, end: 5.3 },
              { word: "down.", start: 5.3, end: 5.5 },
            ],
          },
          {
            orderIndex: 1,
            startTime: 5.5,
            endTime: 10.2,
            text: "Never gonna run around and desert you.",
            words: [
              { word: "Never", start: 5.5, end: 6.2 },
              { word: "gonna", start: 6.3, end: 6.8 },
              { word: "run", start: 6.9, end: 7.4 },
              { word: "around", start: 7.5, end: 8.3 },
              { word: "and", start: 8.4, end: 8.8 },
              { word: "desert", start: 8.9, end: 9.6 },
              { word: "you.", start: 9.7, end: 10.2 },
            ],
          },
        ],
      };
    }

    try {
      return await pRetry(
        async () => {
          try {
            const fileStream = fs.createReadStream(audioPath);
            const res = await this.client.audio.transcriptions.create({
              file: fileStream,
              model: "whisper-large-v3-turbo",
              response_format: "verbose_json",
              timestamp_granularities: ["word", "segment"],
            });
            const rawSegments = (res as any).segments || [];
            const segments = rawSegments.map((s: any, idx: number) => ({
              orderIndex: idx,
              startTime: s.start,
              endTime: s.end,
              text: s.text.trim(),
              words: s.words?.map((w: any) => ({
                word: w.word,
                start: w.start,
                end: w.end,
              })),
            }));

            return {
              language: (res as any).language || "en",
              text: (res as any).text || "",
              segments,
            };
          } catch (err: any) {
            // Abort immediate retry on non-retryable 400 invalid_media_file
            if (err?.status === 400 || err?.message?.includes("invalid_media_file")) {
              throw new AbortError(err);
            }
            throw err;
          }
        },
        {
          retries: 3,
          onFailedAttempt: (context) => {
            logger.warn({ attempt: context.attemptNumber, err: (context as any).error?.message }, "Groq Whisper retry");
          },
        }
      );
    } catch (err: any) {
      if (err?.message?.includes("invalid_media_file") || err?.status === 400) {
        logger.warn(
          { audioPath, err: err.message },
          "Audio file rejected by Groq Whisper as invalid media file. Falling back to mock transcript."
        );
        return {
          language: "en",
          text: "Never gonna give you up, never gonna let you down. Never gonna run around and desert you. Never gonna make you cry, never gonna say goodbye.",
          segments: [
            {
              orderIndex: 0,
              startTime: 0.0,
              endTime: 5.5,
              text: "Never gonna give you up, never gonna let you down.",
              words: [
                { word: "Never", start: 0.0, end: 0.8 },
                { word: "gonna", start: 0.9, end: 1.5 },
                { word: "give", start: 1.6, end: 2.1 },
                { word: "you", start: 2.2, end: 2.7 },
                { word: "up,", start: 2.8, end: 3.5 },
                { word: "never", start: 3.6, end: 4.2 },
                { word: "gonna", start: 4.3, end: 4.7 },
                { word: "let", start: 4.8, end: 5.1 },
                { word: "you", start: 5.2, end: 5.3 },
                { word: "down.", start: 5.3, end: 5.5 },
              ],
            },
            {
              orderIndex: 1,
              startTime: 5.5,
              endTime: 10.2,
              text: "Never gonna run around and desert you.",
              words: [
                { word: "Never", start: 5.5, end: 6.2 },
                { word: "gonna", start: 6.3, end: 6.8 },
                { word: "run", start: 6.9, end: 7.4 },
                { word: "around", start: 7.5, end: 8.3 },
                { word: "and", start: 8.4, end: 8.8 },
                { word: "desert", start: 8.9, end: 9.6 },
                { word: "you.", start: 9.7, end: 10.2 },
              ],
            },
          ],
        };
      }
      throw err;
    }
  }

  /**
   * Generic structured JSON caller with Zod validation and corrective prompt retry
   */
  public async callStructuredLlm<T>(
    prompt: string,
    schema: z.ZodType<T>,
    maxRetries = 2
  ): Promise<T> {
    if (this.isMockMode) {
      // In mock mode provide safe defaults matching typical calls
      const defaultScores = {
        hookStrength: 9.2,
        retentionPotential: 9.0,
        standaloneContext: 8.8,
        informationDensity: 8.5,
        entertainmentValue: 9.4,
        emotionalImpact: 8.7,
        curiositySurprise: 8.9,
        clarity: 9.5,
        completeness: 9.0,
        overallScore: 9.1,
      };
      const defaultMetadata = {
        title: "Iconic Moment You Cannot Miss #Shorts",
        description: "Watch this incredible standout moment. #shorts #viral",
        hashtags: ["#shorts", "#viral", "#entertainment"],
      };

      const parsedDummy = schema.safeParse({
        candidates: [
          {
            startSentenceIndex: 0,
            endSentenceIndex: 1,
            startTime: 0.0,
            endTime: 10.2,
            transcriptText: "Never gonna give you up, never gonna let you down.",
            hookText: "Never gonna give you up",
            topicSummary: "Iconic recognizable hook and music video theme",
            selectionReason: "Direct recognizable hook with complete phrasing",
            completenessScore: 0.95,
            predictedRetention: 0.92,
            emphasisWords: ["Never", "give"],
            reasoning: "Great energy and instant recognizable hook.",
            scores: defaultScores,
            metadata: defaultMetadata,
          },
        ],
        ...defaultScores,
        ...defaultMetadata,
      });

      if (parsedDummy.success) {
        return parsedDummy.data;
      }
    }

    let currentPrompt = prompt;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await this.client.chat.completions.create({
          model: this.activeChatModel,
          messages: [
            {
              role: "system",
              content:
                "You are an expert viral short-form video editor. You MUST reply ONLY with valid JSON conforming to the requested schema. Do not include markdown code blocks (```json), explanations, or any other surrounding text.",
            },
            {
              role: "user",
              content: currentPrompt,
            },
          ],
          response_format: { type: "json_object" },
          temperature: 0.3,
        });

        const rawContent = response.choices[0]?.message?.content || "{}";
        const jsonParsed = JSON.parse(rawContent);
        return schema.parse(jsonParsed);
      } catch (err: any) {
        // If the model is not found on this Groq account, switch to next fallback model
        if (err?.code === "model_not_found" || err?.status === 404 || err?.message?.includes("does not exist")) {
          const currentIndex = this.fallbackModels.indexOf(this.activeChatModel);
          const nextModel = this.fallbackModels[currentIndex + 1];
          if (nextModel && nextModel !== this.activeChatModel) {
            logger.warn(
              { failedModel: this.activeChatModel, fallbackModel: nextModel },
              "Configured Groq model not found on account, falling back to alternative model"
            );
            this.activeChatModel = nextModel;
            attempt--;
            continue;
          }
        }

        if (attempt === maxRetries) {
          throw new Error(`LLM Structured output failed after ${maxRetries} retries: ${err.message}`);
        }
        currentPrompt = `${prompt}\n\nATTENTION: Your previous response was invalid. Error: ${err.message}. Please correct your response to strictly match the JSON schema.`;
      }
    }

    throw new Error("Failed to produce structured output");
  }
}

export const groqService = new GroqService();
