// Runtime & build feature flags with instant localStorage/URL kill-switches.
// Every risky or experimental subsystem can be disabled without a redeploy.

export type FeatureFlagName =
  | "worldManifestV2"
  | "shaderScenes"
  | "rustAudio"
  | "rustSim"
  | "rustVision"
  | "recipes"
  | "limusicSettings"
  | "metrolistMobile"
  | "docPip"
  | "rebrandPreview";

export type FeatureFlags = Record<FeatureFlagName, boolean>;

const DEFAULT_FLAGS: FeatureFlags = {
  worldManifestV2: true,
  shaderScenes: true,
  rustAudio: false, // opt-in beta behind AudioWorklet WASM
  rustSim: false, // opt-in beta behind typed-array WASM
  rustVision: false, // opt-in beta behind Worker WASM
  recipes: true,
  limusicSettings: true,
  metrolistMobile: true,
  docPip: true,
  rebrandPreview: true,
};

const STORAGE_PREFIX = "sc_flag_";

function parseBool(raw: string | null | undefined): boolean | null {
  if (raw === null || raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "on") return true;
  if (v === "0" || v === "false" || v === "off") return false;
  return null;
}

export function getFeatureFlag(name: FeatureFlagName): boolean {
  // 1. URL query override for QA/preview testing (?ff_rustAudio=1)
  if (typeof window !== "undefined" && window.location?.search) {
    try {
      const param = new URLSearchParams(window.location.search).get(`ff_${name}`);
      const parsed = parseBool(param);
      if (parsed !== null) return parsed;
    } catch {
      /* ignore malformed URL */
    }
  }

  // 2. localStorage override (instant user/kill-switch toggle)
  if (typeof localStorage !== "undefined") {
    try {
      const parsed = parseBool(localStorage.getItem(`${STORAGE_PREFIX}${name}`));
      if (parsed !== null) return parsed;
    } catch {
      /* storage may be blocked */
    }
  }

  // 3. Build-time default
  return DEFAULT_FLAGS[name];
}

export function setFeatureFlag(name: FeatureFlagName, enabled: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${name}`, enabled ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function resetFeatureFlag(name: FeatureFlagName): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${name}`);
  } catch {
    /* ignore */
  }
}

export function getAllFeatureFlags(): FeatureFlags {
  const out = {} as FeatureFlags;
  for (const key of Object.keys(DEFAULT_FLAGS) as FeatureFlagName[]) {
    out[key] = getFeatureFlag(key);
  }
  return out;
}
