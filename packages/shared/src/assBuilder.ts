import {
  SubtitleAnimation,
  type SubtitleChunk,
  type SubtitleStyle,
} from "./schemas.js";
import { assertNever } from "./types.js";

export interface AssStyleOptions {
  name: string;
  fontName: string;
  fontSize: number;
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  backColor: string;
  bold?: boolean;
  italic?: boolean;
  borderStyle?: number;
  outline?: number;
  shadow?: number;
  alignment: number;
  marginL: number;
  marginR: number;
  marginV: number;
}

export interface AssDialogueOptions {
  layer?: number;
  startMs: number;
  endMs: number;
  styleName?: string;
  marginL?: number;
  marginR?: number;
  marginV?: number;
  text: string;
}

export class AssBuilder {
  private styles: AssStyleOptions[] = [];
  private dialogues: AssDialogueOptions[] = [];
  private title = "YouTube Shorts Subtitles";

  constructor(title?: string) {
    if (title) this.title = title;
  }

  public static escape(text: string): string {
    const cleaned = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
    return cleaned
      .replace(/\\/g, "\\\\")
      .replace(/\{/g, "\\{")
      .replace(/\}/g, "\\}")
      .replace(/\r?\n/g, "\\N");
  }

  public static formatTimestamp(ms: number): string {
    const totalMs = Math.max(0, Math.round(ms));
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const centiseconds = Math.floor((totalMs % 1000) / 10);

    const mStr = String(minutes).padStart(2, "0");
    const sStr = String(seconds).padStart(2, "0");
    const csStr = String(centiseconds).padStart(2, "0");

    return `${hours}:${mStr}:${sStr}.${csStr}`;
  }

  public static formatSrtTimestamp(ms: number): string {
    const totalMs = Math.max(0, Math.round(ms));
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const millis = totalMs % 1000;

    const hStr = String(hours).padStart(2, "0");
    const mStr = String(minutes).padStart(2, "0");
    const sStr = String(seconds).padStart(2, "0");
    const msStr = String(millis).padStart(3, "0");

    return `${hStr}:${mStr}:${sStr},${msStr}`;
  }

  public addStyle(options: AssStyleOptions): this {
    this.styles.push(options);
    return this;
  }

  public addDialogue(options: AssDialogueOptions): this {
    this.dialogues.push(options);
    return this;
  }

  public build(): string {
    let script = `[Script Info]
Title: ${this.title}
ScriptType: v4.00+
WrapStyle: 2
ScaledBorderAndShadow: yes
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
`;

    for (const s of this.styles) {
      const bold = s.bold !== false ? -1 : 0;
      const italic = s.italic ? -1 : 0;
      const borderStyle = s.borderStyle ?? 1;
      const outline = s.outline ?? 3;
      const shadow = s.shadow ?? 1;

      script += `Style: ${s.name},${s.fontName},${s.fontSize},${s.primaryColor},${s.secondaryColor},${s.outlineColor},${s.backColor},${bold},${italic},0,0,100,100,0,0,${borderStyle},${outline},${shadow},${s.alignment},${s.marginL},${s.marginR},${s.marginV},1\n`;
    }

    script += `\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;

    for (const d of this.dialogues) {
      const layer = d.layer ?? 0;
      const start = AssBuilder.formatTimestamp(d.startMs);
      const end = AssBuilder.formatTimestamp(d.endMs);
      const style = d.styleName ?? "Default";
      const mL = d.marginL ?? 0;
      const mR = d.marginR ?? 0;
      const mV = d.marginV ?? 0;

      script += `Dialogue: ${layer},${start},${end},${style},,${mL},${mR},${mV},,${d.text}\n`;
    }

    return script;
  }
}

export function buildAnimatedDialogueText(
  chunk: SubtitleChunk,
  style: SubtitleStyle
): string {
  const { animation, animationInMs, animationOutMs } = style;

  switch (animation) {
    case SubtitleAnimation.NONE: {
      return buildStaticChunkLines(chunk, style);
    }

    case SubtitleAnimation.FADE: {
      const fadTag = `{\\fad(${animationInMs},${animationOutMs})}`;
      return `${fadTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.POP: {
      const inDur = Math.max(60, animationInMs);
      const t1 = Math.round(inDur * 0.6);
      const t2 = inDur;
      const popTag = `{\\fscx70\\fscy70\\t(0,${t1},\\fscx108\\fscy108)\\t(${t1},${t2},\\fscx100\\fscy100)}`;
      return `${popTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.SLIDE_UP: {
      const inDur = Math.max(60, animationInMs);
      const slideTag = `{\\fad(${Math.round(inDur / 2)},${Math.round(animationOutMs / 2)})}`;
      return `${slideTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.BOUNCE: {
      const inDur = Math.max(80, animationInMs);
      const t1 = Math.round(inDur * 0.5);
      const t2 = Math.round(inDur * 0.8);
      const t3 = inDur;
      const bounceTag = `{\\fscx60\\fscy60\\t(0,${t1},\\fscx115\\fscy115)\\t(${t1},${t2},\\fscx95\\fscy95)\\t(${t2},${t3},\\fscx100\\fscy100)}`;
      return `${bounceTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.TYPEWRITER: {
      return buildKaraokeSweepText(chunk, style, "\\k");
    }

    case SubtitleAnimation.KARAOKE_SWEEP: {
      return buildKaraokeSweepText(chunk, style, "\\kf");
    }

    default:
      return assertNever(animation);
  }
}

function buildStaticChunkLines(chunk: SubtitleChunk, style: SubtitleStyle): string {
  const lineWords: string[][] = [[]];
  let currentLineIdx = 0;

  for (let i = 0; i < chunk.words.length; i++) {
    const word = chunk.words[i]!;
    const escaped = AssBuilder.escape(word.text);
    let wordText = escaped;

    if (word.emphasis) {
      wordText = `{\\c${style.highlightColor}\\b1}${escaped}{\\c${style.primaryColor}\\b0}`;
    }

    if (chunk.lines.length > 1 && currentLineIdx === 0) {
      const line1Joined = lineWords[0]!.map((w) => w.replace(/\{[^}]+\}/g, "")).join(" ");
      if (line1Joined.length > 0 && `${line1Joined} ${word.text}`.length > style.maxCharsPerLine) {
        currentLineIdx = 1;
        lineWords.push([]);
      }
    }

    lineWords[currentLineIdx]!.push(wordText);
  }

  return lineWords.map((lw) => lw.join(" ")).join("\\N");
}

/**
 * Computes word-level centisecond durations conserving chunk duration strictly.
 * For any chunk, sum(result) === Math.round(chunkDurMs / 10).
 */
export function computeKaraokeCentiseconds(chunk: SubtitleChunk): number[] {
  const chunkDurMs = Math.max(0, chunk.endMs - chunk.startMs);
  const totalChunkCs = Math.max(0, Math.round(chunkDurMs / 10));
  const words = chunk.words;
  if (words.length === 0) {
    return [];
  }

  const rawWordDurations: number[] = [];
  let sumRawCs = 0;
  for (const w of words) {
    const wDurMs = Math.max(1, w.endMs - w.startMs);
    const cs = Math.max(1, Math.round(wDurMs / 10));
    rawWordDurations.push(cs);
    sumRawCs += cs;
  }

  if (totalChunkCs === 0) {
    return words.map(() => 0);
  }

  const n = words.length;
  const scaledCs: number[] = [];

  if (totalChunkCs >= n) {
    const remCs = totalChunkCs - n;
    let accumulatedRaw = 0;
    let prevCum = 0;
    for (let i = 0; i < n; i++) {
      if (i === n - 1) {
        const remaining = remCs - prevCum;
        scaledCs.push(1 + remaining);
      } else {
        accumulatedRaw += rawWordDurations[i]!;
        const targetCum = Math.round((accumulatedRaw / sumRawCs) * remCs);
        const allocated = targetCum - prevCum;
        scaledCs.push(1 + allocated);
        prevCum = targetCum;
      }
    }
  } else {
    let accumulatedRaw = 0;
    let prevCum = 0;
    for (let i = 0; i < n; i++) {
      if (i === n - 1) {
        scaledCs.push(totalChunkCs - prevCum);
      } else {
        accumulatedRaw += rawWordDurations[i]!;
        const targetCum = Math.round((accumulatedRaw / sumRawCs) * totalChunkCs);
        scaledCs.push(targetCum - prevCum);
        prevCum = targetCum;
      }
    }
  }

  return scaledCs;
}

export function buildKaraokeSweepText(
  chunk: SubtitleChunk,
  style: SubtitleStyle,
  tag = "\\kf"
): string {
  const words = chunk.words;
  if (words.length === 0) {
    return AssBuilder.escape(chunk.lines.join("\\N"));
  }

  const scaledCs = computeKaraokeCentiseconds(chunk);

  const outputParts: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const cs = scaledCs[i]!;
    const escaped = AssBuilder.escape(w.text);

    let prefix = `{${tag}${cs}}`;
    if (w.emphasis) {
      prefix = `{${tag}${cs}\\c${style.highlightColor}\\fscx110\\fscy110}${escaped}{\\c${style.primaryColor}\\fscx100\\fscy100}`;
      outputParts.push(prefix);
    } else {
      outputParts.push(`${prefix}${escaped}`);
    }
  }

  return outputParts.join(" ");
}

export function generateAssFile(
  chunks: readonly SubtitleChunk[],
  style: SubtitleStyle,
  hookOverlayText?: string
): string {
  const builder = new AssBuilder();

  builder.addStyle({
    name: "Default",
    fontName: style.fontFamily,
    fontSize: style.fontSizePx,
    primaryColor: style.primaryColor,
    secondaryColor: style.highlightColor,
    outlineColor: style.outlineColor,
    backColor: "&H80000000",
    borderStyle: style.preset === "boxed" ? 3 : 1,
    outline: style.outlineWidth,
    shadow: style.shadow,
    alignment: style.alignment,
    marginL: 90,
    marginR: 90,
    marginV: style.marginV,
  });

  builder.addStyle({
    name: "HookOverlay",
    fontName: style.fontFamily,
    fontSize: Math.round(style.fontSizePx * 1.15),
    primaryColor: "&H0000FFFF",
    secondaryColor: "&H00FFFFFF",
    outlineColor: "&H00000000",
    backColor: "&HB0000000",
    borderStyle: 1,
    outline: 4,
    shadow: 3,
    alignment: 8,
    marginL: 90,
    marginR: 90,
    marginV: 260,
  });

  if (hookOverlayText && hookOverlayText.trim().length > 0) {
    const cleanHook = hookOverlayText.trim().split(/\s+/).slice(0, 8).join(" ");
    const escaped = AssBuilder.escape(cleanHook);
    const hookDialogue = `{\\fad(200,300)\\fscx90\\fscy90\\t(0,250,\\fscx100\\fscy100)}${escaped}`;

    builder.addDialogue({
      layer: 1,
      startMs: 0,
      endMs: 2500,
      styleName: "HookOverlay",
      text: hookDialogue,
    });
  }

  for (const chunk of chunks) {
    const dialogueText = buildAnimatedDialogueText(chunk, style);

    builder.addDialogue({
      layer: 0,
      startMs: chunk.startMs,
      endMs: chunk.endMs,
      styleName: "Default",
      text: dialogueText,
    });
  }

  return builder.build();
}

export function generateSrtFromChunks(chunks: readonly SubtitleChunk[]): string {
  let srt = "";
  let index = 1;

  for (const chunk of chunks) {
    const startStr = AssBuilder.formatSrtTimestamp(chunk.startMs);
    const endStr = AssBuilder.formatSrtTimestamp(chunk.endMs);
    const text = chunk.lines.join("\n");

    srt += `${index}\n`;
    srt += `${startStr} --> ${endStr}\n`;
    srt += `${text}\n\n`;
    index++;
  }

  return srt;
}
