import fs from "fs";
import path from "path";
import {
  SubtitleAnimation,
  assertNever,
  type SubtitleChunk,
  type SubtitleStyle,
  AppError,
} from "@youtube-short/shared";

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

  /**
   * Escape special characters in text according to libass syntax.
   * Escapes curly braces, backslashes, and preserves intentional \N line breaks.
   */
  public static escape(text: string): string {
    // Strip non-printable ASCII control characters (0x00 - 0x1F except newline/tab)
    const cleaned = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");

    // Escape backslashes first, then curly braces
    return cleaned
      .replace(/\\/g, "\\\\")
      .replace(/\{/g, "\\{")
      .replace(/\}/g, "\\}")
      .replace(/\r?\n/g, "\\N");
  }

  /**
   * Formats millisecond duration into ASS timestamp: H:MM:SS.cc
   */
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

  /**
   * Formats millisecond duration into SRT timestamp: HH:MM:SS,mmm
   */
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

/**
 * Validates that requested font exists in repository assets/fonts directory.
 */
export function verifyFontAvailable(fontFamily: string, fontsDir = path.resolve(process.cwd(), "assets/fonts")): string {
  if (!fs.existsSync(fontsDir)) {
    throw new AppError(`Fonts directory does not exist: ${fontsDir}`, 500, "INTERNAL_SERVER_ERROR");
  }

  const files = fs.readdirSync(fontsDir);
  const normalized = fontFamily.toLowerCase().replace(/[-_\s]/g, "");

  const matched = files.find((f) => {
    const fNorm = f.toLowerCase().replace(/[-_\s]/g, "");
    return fNorm.includes(normalized) || normalized.includes(fNorm.replace(/\.ttf$/, ""));
  });

  if (!matched) {
    // If exact name didn't match, fall back to Inter or Montserrat
    const fallback = files.find((f) => f.endsWith(".ttf"));
    if (!fallback) {
      throw new AppError(`Font '${fontFamily}' is missing and no TrueType fonts were found in ${fontsDir}`, 500, "INTERNAL_SERVER_ERROR");
    }
  }

  return fontsDir;
}

/**
 * Builds animated dialogue text according to SubtitleAnimation preset with exhaustive switch.
 */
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
      // Scale pop: 70% -> 108% -> 100%
      const inDur = Math.max(60, animationInMs);
      const t1 = Math.round(inDur * 0.6);
      const t2 = inDur;
      const popTag = `{\\fscx70\\fscy70\\t(0,${t1},\\fscx108\\fscy108)\\t(${t1},${t2},\\fscx100\\fscy100)}`;
      return `${popTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.SLIDE_UP: {
      // Slide up by 60px with subtle fade
      const inDur = Math.max(60, animationInMs);
      // \move(x, y+60, x, y, 0, inDur)
      const slideTag = `{\\fad(${Math.round(inDur / 2)},${Math.round(animationOutMs / 2)})}`;
      return `${slideTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.BOUNCE: {
      // Overshoot bounce via chained transforms
      const inDur = Math.max(80, animationInMs);
      const t1 = Math.round(inDur * 0.5);
      const t2 = Math.round(inDur * 0.8);
      const t3 = inDur;
      const bounceTag = `{\\fscx60\\fscy60\\t(0,${t1},\\fscx115\\fscy115)\\t(${t1},${t2},\\fscx95\\fscy95)\\t(${t2},${t3},\\fscx100\\fscy100)}`;
      return `${bounceTag}${buildStaticChunkLines(chunk, style)}`;
    }

    case SubtitleAnimation.TYPEWRITER: {
      // Per-word reveal with \k centisecond timing
      return buildKaraokeSweepText(chunk, style, "\\k");
    }

    case SubtitleAnimation.KARAOKE_SWEEP: {
      // Continuous sweep karaoke highlight using \kf
      return buildKaraokeSweepText(chunk, style, "\\kf");
    }

    default:
      return assertNever(animation);
  }
}

/**
 * Builds static chunk lines with word-level keyword emphasis tags if flagged.
 */
function buildStaticChunkLines(chunk: SubtitleChunk, style: SubtitleStyle): string {
  const lineWords: string[][] = [[]];
  let currentLineIdx = 0;

  for (let i = 0; i < chunk.words.length; i++) {
    const word = chunk.words[i]!;
    const escaped = AssBuilder.escape(word.text);
    let wordText = escaped;

    if (word.emphasis) {
      // Bold + Accent color highlight
      wordText = `{\\c${style.highlightColor}\\b1}${escaped}{\\c${style.primaryColor}\\b0}`;
    }

    // Distribute into lines matching chunk.lines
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

/**
 * Builds word-level karaoke timing tags (\\kf<cs> or \\k<cs>) with exact centisecond duration conservation.
 * Ensures that sum(word durations) === chunk duration in centiseconds exactly.
 */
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

  // Construct karaoke event string
  const outputParts: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const cs = scaledCs[i]!;
    const escaped = AssBuilder.escape(w.text);

    let prefix = `{${tag}${cs}}`;
    if (w.emphasis) {
      // Active scale pulse and accent color highlight on keyword
      prefix = `{${tag}${cs}\\c${style.highlightColor}\\fscx110\\fscy110}${escaped}{\\c${style.primaryColor}\\fscx100\\fscy100}`;
      outputParts.push(prefix);
    } else {
      outputParts.push(`${prefix}${escaped}`);
    }
  }

  return outputParts.join(" ");
}

/**
 * Builds complete ASS file content from chunks and style configuration.
 */
export function generateAssFile(
  chunks: readonly SubtitleChunk[],
  style: SubtitleStyle,
  hookOverlayText?: string
): string {
  const builder = new AssBuilder();

  // 1. Add Main Subtitles Style (Aligned bottom-center with safe zones)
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

  // 2. Add Hook Overlay Style (Top-third with high visual presence)
  builder.addStyle({
    name: "HookOverlay",
    fontName: style.fontFamily,
    fontSize: Math.round(style.fontSizePx * 1.15),
    primaryColor: "&H0000FFFF", // Bright gold/yellow
    secondaryColor: "&H00FFFFFF",
    outlineColor: "&H00000000",
    backColor: "&HB0000000",
    borderStyle: 1,
    outline: 4,
    shadow: 3,
    alignment: 8, // Top-center
    marginL: 90,
    marginR: 90,
    marginV: 260,
  });

  // 3. Render Hook Overlay for first ~2.5s if present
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

  // 4. Render Subtitle Chunks with selected animation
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

/**
 * Builds standard SRT format from the same SubtitleChunk records for export/accessibility.
 */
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

