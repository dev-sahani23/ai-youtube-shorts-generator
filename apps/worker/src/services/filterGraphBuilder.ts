import {
  ShortTransition,
  assertNever,
  type CropMode,
} from "@youtube-short/shared";

/**
 * Escapes file path for FFmpeg filtergraph on all OS platforms (including Windows).
 * Colons and backslashes must be escaped, and single quotes handled.
 */
export function escapeFilterPath(filePath: string): string {
  // Convert Windows backslashes to forward slashes
  let sanitized = filePath.replace(/\\/g, "/");
  // Escape colons in Windows drive letters (e.g. C: -> C\:)
  sanitized = sanitized.replace(/:/g, "\\:");
  // Escape single quotes
  sanitized = sanitized.replace(/'/g, "\\'");
  return sanitized;
}

export interface VideoDimensions {
  width: number;
  height: number;
}

export interface FilterNode {
  name: string;
  args?: string;
  inputs?: string[];
  outputs?: string[];
}

export class FilterGraphBuilder {
  private videoFilters: string[] = [];
  private audioFilters: string[] = [];

  /**
   * Adds video crop/scale according to crop strategy.
   */
  public addCrop(mode: CropMode = "center"): this {
    if (mode === "center") {
      // 9:16 Center Crop
      this.videoFilters.push("scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920");
    } else if (mode === "blur-background") {
      // Blur-background letterbox for wide footage
      this.videoFilters.push(
        "split=2[v_fg][v_bg];[v_bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5[v_blurred];[v_fg]scale=1080:1920:force_original_aspect_ratio=decrease[v_fit];[v_blurred][v_fit]overlay=(W-w)/2:(H-h)/2"
      );
    }
    return this;
  }

  /**
   * Adds video and matching audio transition.
   */
  public addTransition(
    transition: ShortTransition,
    durationMs: number
  ): this {
    const durSec = durationMs / 1000;

    switch (transition) {
      case ShortTransition.NONE:
        break;

      case ShortTransition.FADE: {
        const inSec = 0.25;
        const outSec = 0.3;
        const outStartSec = Math.max(0, durSec - outSec);

        this.videoFilters.push(`fade=t=in:st=0:d=${inSec},fade=t=out:st=${outStartSec.toFixed(3)}:d=${outSec}`);
        this.audioFilters.push(`afade=t=in:st=0:d=${inSec},afade=t=out:st=${outStartSec.toFixed(3)}:d=${outSec}`);
        break;
      }

      case ShortTransition.ZOOM_PUNCH: {
        // Dynamic punch-in on the hook for first 12 frames (0.4s @ 30fps) easing from 1.15x to 1.0x
        const punchExpr =
          "zoompan=z='if(lte(on,12),1.15-0.15*(on/12),1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30";
        this.videoFilters.push(punchExpr);
        break;
      }

      case ShortTransition.CROSSFADE: {
        // Crossfade for multi-segment stitch or cuts
        // Applied at segment junctions
        break;
      }

      default:
        assertNever(transition);
    }

    return this;
  }

  /**
   * Adds professional audio mastering: highpass filter + EBU R128 loudness normalization.
   */
  public addAudioMastering(): this {
    // 80Hz highpass to remove mic rumble + YouTube Shorts target -14 LUFS, TP -1.5dB
    this.audioFilters.push("highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11");
    return this;
  }

  /**
   * Burns ASS subtitles last so animations are rendered crisp at 1080x1920.
   */
  public addSubtitles(assPath: string, fontsDir?: string): this {
    const escapedAss = escapeFilterPath(assPath);
    let subFilter = `subtitles=filename='${escapedAss}'`;

    if (fontsDir) {
      const escapedFonts = escapeFilterPath(fontsDir);
      subFilter += `:fontsdir='${escapedFonts}'`;
    }

    this.videoFilters.push(subFilter);
    return this;
  }

  public buildVideoFilter(): string {
    return this.videoFilters.join(",");
  }

  public buildAudioFilter(): string {
    return this.audioFilters.join(",");
  }
}
