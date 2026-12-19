// World Manifest v2 — decouples cinematic Worlds, scene packs, clock faces,
// accessibility contrast metadata, and performance tiers from legacy THEMES.

export type WorldMotionTier = "static" | "calm" | "cinematic" | "shader";
export type WorldPerfCost = "low" | "medium" | "high";
export type WorldCategory =
  | "natural"
  | "cinematic"
  | "anime-inspired"
  | "animation-inspired"
  | "racing"
  | "abstract"
  | "shader";

export interface WorldManifestV2 {
  schemaVersion: 2;
  id: string;
  legacyId?: string;
  name: string;
  categories: WorldCategory[];
  tags: string[];
  mood: string[];
  motion: WorldMotionTier;
  performance: WorldPerfCost;
  light: boolean;
  palette: {
    baseBg: [string, string, string];
    text: string;
    accent: string;
    accent2: string;
  };
  scene: {
    pack: string;
    archetype: string;
    renderer: "css" | "canvas2d" | "webgl2";
    shaderId?: string;
  };
  defaultClockFace: string;
  effects: {
    grain: number;
    vignette: number;
    letterbox: boolean;
    scrim: number;
  };
  accessibility: {
    contrastRatio: number;
    flashing: boolean;
    reducedMotionSafe: boolean;
  };
  rights: {
    basis: "original";
    reviewed: boolean;
  };
}
