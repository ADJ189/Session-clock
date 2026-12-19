// ── Browser Engine Profiles ───────────────────────────────────────────
// Consolidates per-engine graphics, audio, storage, and lifecycle tuning into
// deterministic profile tables keyed by Engine + OS rather than scattering UA
// checks across renderers and controllers.

import { ENGINE, OS, type Engine, type OSFamily } from "../platform";

export type EngineProfileId =
  | "blink-desktop"
  | "gecko-desktop"
  | "webkit-desktop"
  | "blink-mobile"
  | "webkit-mobile";

export interface EngineProfile {
  readonly id: EngineProfileId;
  readonly label: string;
  readonly maxPixels: number;
  readonly dprCap: number;
  readonly maxAmbientFps: number;
  readonly backdropBlurScale: number; // 0..1 multiplier on CSS blur radius
  readonly maxWillChangeLayers: number;
  readonly wasmAudioSimd: boolean;
  readonly documentPiP: boolean;
  readonly preferPagehideFlush: boolean;
  readonly itpEvictionRisk: boolean;
  readonly mobileShell: boolean;
  readonly disallowCanvasFilter: boolean;
  readonly hapticsSupported: boolean;
}

export const ENGINE_PROFILES: Record<EngineProfileId, EngineProfile> = {
  "blink-desktop": {
    id: "blink-desktop",
    label: "Blink Desktop",
    maxPixels: 3_600_000,
    dprCap: 2.0,
    maxAmbientFps: 60,
    backdropBlurScale: 1.0,
    maxWillChangeLayers: 8,
    wasmAudioSimd: true,
    documentPiP: true,
    preferPagehideFlush: false,
    itpEvictionRisk: false,
    mobileShell: false,
    disallowCanvasFilter: false,
    hapticsSupported: false,
  },
  "gecko-desktop": {
    id: "gecko-desktop",
    label: "Gecko Desktop",
    maxPixels: 3_000_000,
    dprCap: 1.75,
    maxAmbientFps: 60,
    backdropBlurScale: 0.65,
    maxWillChangeLayers: 4,
    wasmAudioSimd: true,
    documentPiP: false,
    preferPagehideFlush: true,
    itpEvictionRisk: false,
    mobileShell: false,
    disallowCanvasFilter: false,
    hapticsSupported: false,
  },
  "webkit-desktop": {
    id: "webkit-desktop",
    label: "WebKit Desktop",
    maxPixels: 2_200_000,
    dprCap: 1.75,
    maxAmbientFps: 60,
    backdropBlurScale: 0.75,
    maxWillChangeLayers: 4,
    wasmAudioSimd: true,
    documentPiP: false,
    preferPagehideFlush: true,
    itpEvictionRisk: true,
    mobileShell: false,
    disallowCanvasFilter: true,
    hapticsSupported: false,
  },
  "blink-mobile": {
    id: "blink-mobile",
    label: "Blink Mobile",
    maxPixels: 1_200_000,
    dprCap: 1.5,
    maxAmbientFps: 30,
    backdropBlurScale: 0.5,
    maxWillChangeLayers: 3,
    wasmAudioSimd: true,
    documentPiP: false,
    preferPagehideFlush: true,
    itpEvictionRisk: false,
    mobileShell: true,
    disallowCanvasFilter: false,
    hapticsSupported: true,
  },
  "webkit-mobile": {
    id: "webkit-mobile",
    label: "WebKit Mobile",
    maxPixels: 1_100_000,
    dprCap: 1.5,
    maxAmbientFps: 30,
    backdropBlurScale: 0.5,
    maxWillChangeLayers: 2,
    wasmAudioSimd: true,
    documentPiP: false,
    preferPagehideFlush: true,
    itpEvictionRisk: true,
    mobileShell: true,
    disallowCanvasFilter: true,
    hapticsSupported: false,
  },
};

export function resolveEngineProfileId(engine: Engine, os: OSFamily): EngineProfileId {
  const isMobile = os === "ios" || os === "ipados" || os === "android";
  if (engine === "webkit" || os === "ios" || os === "ipados") {
    return isMobile ? "webkit-mobile" : "webkit-desktop";
  }
  if (engine === "gecko") {
    return "gecko-desktop";
  }
  return isMobile ? "blink-mobile" : "blink-desktop";
}

export function getEngineProfile(engine: Engine = ENGINE, os: OSFamily = OS): EngineProfile {
  return ENGINE_PROFILES[resolveEngineProfileId(engine, os)];
}

/** Compute a pixel-area-capped backing-store DPR for the active engine profile. */
export function computeSafeCanvasScale(
  cssWidth: number,
  cssHeight: number,
  deviceDpr: number,
  profile: EngineProfile = getEngineProfile(),
): number {
  const safeW = Math.max(1, cssWidth);
  const safeH = Math.max(1, cssHeight);
  const baseDpr = Math.min(Math.max(1, deviceDpr || 1), profile.dprCap);
  const area = safeW * safeH * baseDpr * baseDpr;
  if (area <= profile.maxPixels) return baseDpr;
  return Math.max(0.5, Math.sqrt(profile.maxPixels / (safeW * safeH)));
}
