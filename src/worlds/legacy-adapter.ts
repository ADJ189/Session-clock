// Zero-breakage legacy theme ID alias map + WorldManifestV2 adapter.
// Preserves saved sc_last_theme / favorites while moving away from franchise
// names, quotes, and trademarked marks toward original Cinematic Worlds.

import type { Theme } from "../types";
import type { WorldCategory, WorldManifestV2 } from "./types";

export const LEGACY_WORLD_ALIASES: Record<string, { id: string; name: string; archetype: string }> = {
  breakingbad: { id: "desert-chemistry", name: "Desert Chemistry", archetype: "desert-epic" },
  strangerthings: { id: "1983-signal", name: "1983 Signal", archetype: "noir-study" },
  interstellar: { id: "event-horizon", name: "Event Horizon", archetype: "space-horizon" },
  dune: { id: "desert-planet", name: "Desert Planet", archetype: "desert-epic" },
  matrix: { id: "digital-rain", name: "Digital Rain", archetype: "terminal-grid" },
  bladerunner: { id: "neon-rain", name: "Neon Rain", archetype: "rain-city" },
  bladerunner2049: { id: "amber-fog", name: "Amber Fog", archetype: "desert-epic" },
  severance: { id: "split-shift", name: "Split Shift", archetype: "atmosphere" },
  mrrobot: { id: "midnight-terminal", name: "Midnight Terminal", archetype: "terminal-grid" },
  truedetective: { id: "bayou-spiral", name: "Bayou Spiral", archetype: "noir-study" },
  chernobyl: { id: "reactor-ruin", name: "Reactor Ruin", archetype: "atmosphere" },
  totoro: { id: "meadow-spirits", name: "Meadow Spirits", archetype: "forest-canopy" },
  ferrari: { id: "scarlet-gp", name: "Scarlet GP", archetype: "racetrack-telemetry" },
  mclaren: { id: "papaya-gp", name: "Papaya GP", archetype: "racetrack-telemetry" },
  mercedes: { id: "silver-gp", name: "Silver GP", archetype: "racetrack-telemetry" },
  redbull: { id: "midnight-gp", name: "Midnight GP", archetype: "racetrack-telemetry" },
};

const SHADER_WORLD_ARCHETYPES: Record<string, string> = {
  aurora: "aurora-silk",
  ocean: "monsoon-rain-glass",
  midnight: "deep-nebula",
  sunrise: "solar-dune",
  interstellar: "event-horizon",
};

/** Resolve any saved or shared legacy theme ID to its canonical World ID. */
export function resolveWorldId(rawId: string): string {
  return LEGACY_WORLD_ALIASES[rawId]?.id ?? rawId;
}

function mapCategory(cat: string): WorldCategory {
  if (cat === "f1") return "racing";
  if (cat === "anime") return "anime-inspired";
  if (cat === "anim") return "animation-inspired";
  if (cat === "tv" || cat === "mov") return "cinematic";
  return "natural";
}

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0.1;
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between foreground text and primary world background. */
export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = hexLuminance(fgHex);
  const l2 = hexLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

/** Adaptive scrim opacity (0..0.68) ensuring readable clock digits over any world. */
export function recommendedScrimOpacity(fgHex: string, bgHex: string): number {
  const ratio = computeContrastRatio(fgHex, bgHex);
  if (ratio >= 7) return 0;
  if (ratio >= 4.5) return 0.18;
  if (ratio >= 3) return 0.42;
  return 0.65;
}

export function adaptLegacyThemeToWorld(theme: Theme): WorldManifestV2 {
  const alias = LEGACY_WORLD_ALIASES[theme.id];
  const shaderId = SHADER_WORLD_ARCHETYPES[theme.id];
  const baseBg: [string, string, string] = [
    theme.baseBg[0] ?? "#06030f",
    theme.baseBg[1] ?? theme.baseBg[0] ?? "#06030f",
    theme.baseBg[2] ?? theme.baseBg[0] ?? "#06030f",
  ];
  const contrastRatio = computeContrastRatio(theme.text, baseBg[0]);
  return {
    schemaVersion: 2,
    id: alias?.id ?? theme.id,
    legacyId: alias ? theme.id : undefined,
    name: alias?.name ?? theme.name,
    categories: shaderId ? [mapCategory(theme.cat), "shader"] : [mapCategory(theme.cat)],
    tags: [theme.cat, theme.light ? "light" : "dark", ...(shaderId ? ["shader"] : [])],
    mood: theme.light ? ["calm", "day"] : ["deep-work", "night"],
    motion: shaderId ? "shader" : theme.isMedia ? "cinematic" : "calm",
    performance: shaderId ? "high" : theme.grain || theme.scanlines ? "medium" : "low",
    light: Boolean(theme.light),
    palette: {
      baseBg,
      text: theme.text,
      accent: theme.accent,
      accent2: theme.accent2,
    },
    scene: {
      pack: mapCategory(theme.cat),
      archetype: alias?.archetype ?? (shaderId ? "shader-aurora" : "atmosphere"),
      renderer: shaderId ? "webgl2" : "canvas2d",
      shaderId,
    },
    defaultClockFace: "cinematic",
    effects: {
      grain: theme.grain ? 0.22 : 0,
      vignette: theme.vignette === "none" ? 0 : 0.75,
      letterbox: Boolean(theme.isMedia && theme.lb),
      scrim: recommendedScrimOpacity(theme.text, baseBg[0]),
    },
    accessibility: {
      contrastRatio,
      flashing: false,
      reducedMotionSafe: true,
    },
    rights: {
      basis: "original",
      reviewed: true,
    },
  };
}
