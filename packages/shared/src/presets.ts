import type { SubtitleStyleConfig } from "./schemas.js";

export interface SubtitlePreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly preview: string;
  readonly style: SubtitleStyleConfig;
}

export const SUBTITLE_PRESETS = [
  {
    id: "hormozi-yellow",
    name: "Viral Punch (Hormozi)",
    description: "High-contrast bold font with bright yellow karaoke highlight",
    preview: "BOLD & HIGH ENERGY",
    style: {
      fontFamily: "Montserrat-Black",
      fontSize: 42,
      primaryColor: "&H00FFFFFF", // White in ASS &HAABBGGRR
      highlightColor: "&H0000E5FF", // Vibrant Yellow
      outlineColor: "&H00000000", // Solid black outline
      outlineWidth: 4,
      backColor: "&H80000000",
      position: "bottom",
      alignment: 2, // bottom-center
      marginV: 240,
      marginH: 60,
      maxLines: 2,
      maxCharsPerLine: 20,
      karaokeEffect: true,
    },
  },
  {
    id: "minimal-clean",
    name: "Minimal Modern",
    description: "Sleek sans-serif with subtle background box",
    preview: "Clean & understated",
    style: {
      fontFamily: "Inter-SemiBold",
      fontSize: 34,
      primaryColor: "&H00FFFFFF",
      highlightColor: "&H00D0FFFF",
      outlineColor: "&H00111111",
      outlineWidth: 2,
      backColor: "&HA0000000",
      position: "bottom",
      alignment: 2,
      marginV: 220,
      marginH: 80,
      maxLines: 2,
      maxCharsPerLine: 26,
      karaokeEffect: false,
    },
  },
  {
    id: "electric-neon",
    name: "Cyber Neon",
    description: "Cyberpunk neon cyan text with magenta active word highlight",
    preview: "ELECTRIC CYBER VIBES",
    style: {
      fontFamily: "Montserrat-Bold",
      fontSize: 40,
      primaryColor: "&H00FFFF00", // Cyan
      highlightColor: "&H00FF00FF", // Magenta
      outlineColor: "&H00200020",
      outlineWidth: 3,
      backColor: "&H60000000",
      position: "center",
      alignment: 5, // center
      marginV: 0,
      marginH: 50,
      maxLines: 2,
      maxCharsPerLine: 22,
      karaokeEffect: true,
    },
  },
  {
    id: "classic-cinema",
    name: "Cinematic Gold",
    description: "Warm gold hues with balanced bottom placement",
    preview: "Timeless storytelling style",
    style: {
      fontFamily: "Roboto-Medium",
      fontSize: 36,
      primaryColor: "&H00F5F5F5",
      highlightColor: "&H0000BFFF", // Deep amber
      outlineColor: "&H00000000",
      outlineWidth: 3,
      backColor: "&H80000000",
      position: "bottom",
      alignment: 2,
      marginV: 200,
      marginH: 70,
      maxLines: 2,
      maxCharsPerLine: 24,
      karaokeEffect: true,
    },
  },
] as const satisfies readonly SubtitlePreset[];

