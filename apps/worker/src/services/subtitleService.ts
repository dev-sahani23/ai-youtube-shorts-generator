import {
  type SubtitleStyleConfig,
  type SubtitleStyle,
  type SubtitleChunk,
  SubtitleStyleSchema,
} from "@youtube-short/shared";
import { chunkWordsIntoPhrases, type RawWordInput } from "./phraseChunker.js";
import {
  AssBuilder,
  generateAssFile,
  generateSrtFromChunks,
  verifyFontAvailable,
} from "./assBuilder.js";

export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface TranscriptSliceSegment {
  startTime: number;
  endTime: number;
  text: string;
  words?: WordTimestamp[];
}

export class SubtitleService {
  /**
   * Formats seconds into SRT timestamp (HH:MM:SS,mmm)
   */
  public formatSrtTimestamp(seconds: number): string {
    const totalMs = Math.max(0, Math.round(seconds * 1000));
    return AssBuilder.formatSrtTimestamp(totalMs);
  }

  /**
   * Formats seconds into ASS timestamp (H:MM:SS.cc)
   */
  public formatAssTimestamp(seconds: number): string {
    const totalMs = Math.max(0, Math.round(seconds * 1000));
    return AssBuilder.formatTimestamp(totalMs);
  }

  /**
   * Intelligent line breaker that avoids mid-word breaks and respects maxCharsPerLine
   */
  public breakIntoLines(text: string, maxCharsPerLine = 24, maxLines = 2): string {
    const words = text.trim().split(/\s+/);
    const lines: string[] = [];
    let currentLine = "";

    for (const word of words) {
      if (!currentLine) {
        currentLine = word;
      } else if (currentLine.length + 1 + word.length <= maxCharsPerLine) {
        currentLine += " " + word;
      } else {
        lines.push(currentLine);
        currentLine = word;
        if (lines.length >= maxLines) break;
      }
    }

    if (currentLine && lines.length < maxLines) {
      lines.push(currentLine);
    }

    return lines.join("\n");
  }

  /**
   * Converts transcript segments covering a clip into phrase-aware SubtitleChunks.
   */
  public buildChunksFromSegments(
    segments: readonly TranscriptSliceSegment[],
    clipStartMs: number,
    clipDurationMs: number,
    options: {
      maxWordsPerChunk?: number;
      maxCharsPerLine?: number;
      emphasisWords?: readonly string[];
      uppercase?: boolean;
    } = {}
  ): SubtitleChunk[] {
    const words: RawWordInput[] = [];

    for (const seg of segments) {
      if (Array.isArray(seg.words) && seg.words.length > 0) {
        for (const w of seg.words) {
          const text = (w.word ?? "").trim();
          if (text) {
            words.push({
              text,
              startMs: Math.round(w.start * 1000),
              endMs: Math.round(w.end * 1000),
            });
          }
        }
      } else {
        // Break segment text evenly
        const split = seg.text.trim().split(/\s+/).filter(Boolean);
        const segDur = Math.max(100, Math.round((seg.endTime - seg.startTime) * 1000));
        const perWord = Math.floor(segDur / Math.max(1, split.length));
        split.forEach((w, idx) => {
          const s = Math.round(seg.startTime * 1000) + idx * perWord;
          words.push({
            text: w,
            startMs: s,
            endMs: Math.min(Math.round(seg.endTime * 1000), s + perWord),
          });
        });
      }
    }

    return chunkWordsIntoPhrases(words, clipStartMs, clipDurationMs, options);
  }

  /**
   * Generates standard SRT subtitle string from segments
   */
  public generateSrt(
    segments: TranscriptSliceSegment[],
    clipStart: number
  ): string {
    let srt = "";
    let index = 1;

    for (const seg of segments) {
      const relStart = Math.max(0, seg.startTime - clipStart);
      const relEnd = Math.max(relStart + 0.5, seg.endTime - clipStart);
      const text = this.breakIntoLines(seg.text);

      srt += `${index}\n`;
      srt += `${this.formatSrtTimestamp(relStart)} --> ${this.formatSrtTimestamp(relEnd)}\n`;
      srt += `${text}\n\n`;
      index++;
    }

    return srt;
  }

  /**
   * Generates styled ASS subtitle content with karaoke highlighting
   */
  public generateAss(
    segments: TranscriptSliceSegment[],
    clipStartSeconds: number,
    style: SubtitleStyleConfig,
    hookOverlayText?: string
  ): string {
    const clipStartMs = Math.round(clipStartSeconds * 1000);
    const lastSeg = segments[segments.length - 1];
    const clipDurMs = lastSeg ? Math.round((lastSeg.endTime - clipStartSeconds) * 1000) : 60000;

    const parsedStyle: SubtitleStyle = SubtitleStyleSchema.parse({
      fontFamily: style.fontFamily,
      fontSizePx: style.fontSizePx ?? style.fontSize ?? 38,
      primaryColor: style.primaryColor,
      highlightColor: style.highlightColor,
      outlineColor: style.outlineColor,
      outlineWidth: style.outlineWidth,
      shadow: style.shadow ?? 1,
      alignment: style.alignment ?? 2,
      marginV: style.marginV ?? 480,
      uppercase: style.uppercase ?? true,
      animation: style.animation ?? "KARAOKE_SWEEP",
      animationInMs: style.animationInMs ?? 150,
      animationOutMs: style.animationOutMs ?? 150,
      maxWordsPerChunk: style.maxWordsPerChunk ?? 4,
      maxCharsPerLine: style.maxCharsPerLine ?? 18,
      preset: style.preset ?? "karaoke-neon",
    });

    const chunks = this.buildChunksFromSegments(segments, clipStartMs, clipDurMs, {
      maxWordsPerChunk: parsedStyle.maxWordsPerChunk,
      maxCharsPerLine: parsedStyle.maxCharsPerLine,
      uppercase: parsedStyle.uppercase,
    });

    return generateAssFile(chunks, parsedStyle, hookOverlayText);
  }

  /**
   * Generates complete ASS file directly from SubtitleChunk[] and SubtitleStyle
   */
  public generateAssFromChunks(
    chunks: readonly SubtitleChunk[],
    style: SubtitleStyle,
    hookOverlayText?: string
  ): string {
    return generateAssFile(chunks, style, hookOverlayText);
  }

  /**
   * Generates complete SRT file directly from SubtitleChunk[]
   */
  public generateSrtFromChunks(chunks: readonly SubtitleChunk[]): string {
    return generateSrtFromChunks(chunks);
  }

  /**
   * Verifies font availability in repository fonts directory
   */
  public verifyFont(fontFamily: string): string {
    return verifyFontAvailable(fontFamily);
  }
}

export const subtitleService = new SubtitleService();
