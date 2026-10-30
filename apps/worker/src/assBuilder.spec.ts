import { describe, it, expect } from "vitest";
import {
  AssBuilder,
  generateAssFile,
  buildAnimatedDialogueText,
} from "./services/assBuilder.js";
import {
  SubtitleAnimation,
  type SubtitleChunk,
  type SubtitleStyle,
} from "@youtube-short/shared";

describe("ASS Builder & Golden Snapshots", () => {
  const sampleChunk: SubtitleChunk = {
    index: 0,
    startMs: 500,
    endMs: 2500,
    lines: ["Viral Hook That", "Grabs Attention"],
    words: [
      { text: "Viral", startMs: 500, endMs: 900, emphasis: false },
      { text: "Hook", startMs: 950, endMs: 1400, emphasis: true },
      { text: "That", startMs: 1450, endMs: 1800, emphasis: false },
      { text: "Grabs", startMs: 1850, endMs: 2100, emphasis: false },
      { text: "Attention", startMs: 2150, endMs: 2500, emphasis: true },
    ],
  };

  const baseStyle: SubtitleStyle = {
    fontFamily: "Inter",
    fontSizePx: 70,
    primaryColor: "&H00FFFFFF",
    highlightColor: "&H0000FFFF",
    outlineColor: "&H00000000",
    outlineWidth: 3,
    shadow: 1,
    alignment: 2,
    marginV: 280,
    uppercase: false,
    animation: SubtitleAnimation.NONE,
    animationInMs: 150,
    animationOutMs: 150,
    maxWordsPerChunk: 4,
    maxCharsPerLine: 18,
    preset: "clean",
  };

  describe("Libass Character Escaping", () => {
    it("should escape curly braces, backslashes, and replace newlines with \\N", () => {
      const dangerousInput = "Curly {brace} and backslash \\ and line1\nline2\r\nline3";
      const escaped = AssBuilder.escape(dangerousInput);

      expect(escaped).toContain("\\{brace\\}");
      expect(escaped).toContain("\\\\");
      expect(escaped).toContain("line1\\Nline2\\Nline3");
      expect(escaped).not.toContain("\n");
      expect(escaped).not.toContain("\r");
    });

    it("should preserve double quotes, single quotes, and punctuation", () => {
      const quoteInput = 'He said: "This is 100% \'viral\'!"';
      const escaped = AssBuilder.escape(quoteInput);
      expect(escaped).toBe('He said: "This is 100% \'viral\'!"');
    });
  });

  describe("Golden Snapshots for Each SubtitleAnimation Variant", () => {
    const animations = [
      SubtitleAnimation.NONE,
      SubtitleAnimation.FADE,
      SubtitleAnimation.POP,
      SubtitleAnimation.SLIDE_UP,
      SubtitleAnimation.TYPEWRITER,
      SubtitleAnimation.BOUNCE,
      SubtitleAnimation.KARAOKE_SWEEP,
    ];

    for (const anim of animations) {
      it(`snapshot for SubtitleAnimation.${anim}`, () => {
        const style: SubtitleStyle = {
          ...baseStyle,
          animation: anim,
        };

        const dialogueText = buildAnimatedDialogueText(sampleChunk, style);
        expect(dialogueText).toMatchSnapshot();

        // Also verify complete ASS file output snapshot
        const fullAss = generateAssFile([sampleChunk], style, "WATCH THIS FIRST!");
        expect(fullAss).toMatchSnapshot();
      });
    }
  });
});

