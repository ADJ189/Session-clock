// Central storage schema registry — keeps sc_* internal keys intact across
// the Aurihour rebrand so existing installed PWA users keep zero data loss.

export const BOOT_PREF_KEYS = [
  "sc_last_theme",
  "sc_locale",
  "sc_quality",
  "sc_privacy",
  "sc_sentry_enabled",
  "sc_onboarded_v2",
] as const;

export const IDB_DB_NAME = "aurihour_store";
export const IDB_DB_VERSION = 1;

export const IDB_STORES = [
  "sessions",
  "recipes",
  "customWorlds",
  "weatherCache",
] as const;

export type IdbStoreName = (typeof IDB_STORES)[number];

export interface StorageEstimateSummary {
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}

export async function getStorageSummary(): Promise<StorageEstimateSummary> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { usageBytes: 0, quotaBytes: 0, persisted: false };
  }
  try {
    const est = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted
      ? await navigator.storage.persisted()
      : false;
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
      persisted,
    };
  } catch {
    return { usageBytes: 0, quotaBytes: 0, persisted: false };
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
