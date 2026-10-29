import type { SubtitleStyleConfig } from "@youtube-short/shared";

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
    const s = Math.max(0, seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s - Math.floor(s)) * 1000);

    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  }

  /**
   * Formats seconds into ASS timestamp (H:MM:SS.cc)
   */
  public formatAssTimestamp(seconds: number): string {
    const s = Math.max(0, seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = Math.floor(s % 60);
    const cs = Math.floor((s - Math.floor(s)) * 100);

    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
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
   * Generates standard SRT subtitle string
   */
  public generateSrt(segments: TranscriptSliceSegment[], clipStart: number): string {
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
    clipStart: number,
    style: SubtitleStyleConfig
  ): string {
    const header = `[Script Info]
Title: YouTube Shorts Subtitles
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${style.fontFamily},${style.fontSize},${style.primaryColor},${style.highlightColor},${style.outlineColor},${style.backColor},-1,0,0,0,100,100,0,0,1,${style.outlineWidth},1,${style.alignment},${style.marginH},${style.marginH},${style.marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    let events = "";

    for (const seg of segments) {
      const relStart = Math.max(0, seg.startTime - clipStart);
      const relEnd = Math.max(relStart + 0.5, seg.endTime - clipStart);
      const formattedStart = this.formatAssTimestamp(relStart);
      const formattedEnd = this.formatAssTimestamp(relEnd);

      let dialogueText = "";

      if (style.karaokeEffect && seg.words && seg.words.length > 0) {
        // Karaoke word-level highlighting using \k tags (\k<duration_in_centiseconds>)
        dialogueText = seg.words
          .map((w) => {
            const durationCs = Math.max(10, Math.floor((w.end - w.start) * 100));
            return `{\\k${durationCs}}${w.word}`;
          })
          .join(" ");
      } else {
        dialogueText = this.breakIntoLines(seg.text, style.maxCharsPerLine, style.maxLines).replace(
          /\n/g,
          "\\N"
        );
      }

      events += `Dialogue: 0,${formattedStart},${formattedEnd},Default,,0,0,0,,${dialogueText}\n`;
    }

    return header + events;
  }
}

export const subtitleService = new SubtitleService();
