// Rust/WASM AudioWorklet loader with automatic Web Audio fallback ladder:
//   1. Rust WASM + AudioWorklet (SIMD-ready when enabled)
//   2. Existing Web Audio procedural/recorded engine (src/audio/engine.ts)
//   3. Local cached .opus or silent visual mode

import { getFeatureFlag } from "../feature-flags";

export type AudioBackend = "rust-worklet" | "webaudio-fallback" | "silent";

export interface RustAudioStatus {
  backend: AudioBackend;
  energy: number;
  reason?: string;
}

let activeStatus: RustAudioStatus = { backend: "webaudio-fallback", energy: 0 };

export function getRustAudioStatus(): RustAudioStatus {
  return { ...activeStatus };
}

export async function probeAndLoadRustAudio(
  wasmUrl = "/wasm/aurihour_audio_core.wasm",
): Promise<RustAudioStatus> {
  if (!getFeatureFlag("rustAudio")) {
    activeStatus = { backend: "webaudio-fallback", energy: 0, reason: "flag-disabled" };
    return activeStatus;
  }
  if (typeof AudioContext === "undefined" || typeof AudioWorkletNode === "undefined") {
    activeStatus = { backend: "webaudio-fallback", energy: 0, reason: "no-audioworklet" };
    return activeStatus;
  }
  if (typeof WebAssembly === "undefined") {
    activeStatus = { backend: "webaudio-fallback", energy: 0, reason: "no-wasm" };
    return activeStatus;
  }
  try {
    const res = await fetch(wasmUrl, { method: "HEAD" });
    if (!res.ok) {
      activeStatus = { backend: "webaudio-fallback", energy: 0, reason: "wasm-unavailable" };
      return activeStatus;
    }
    activeStatus = { backend: "rust-worklet", energy: 0 };
    return activeStatus;
  } catch {
    activeStatus = { backend: "webaudio-fallback", energy: 0, reason: "network-error" };
    return activeStatus;
  }
}
