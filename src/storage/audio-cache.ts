// Local cache for remote ambient audio loops (currently served from jsDelivr).
// Prefers Cache Storage / OPFS so downloaded audio stays local & offline-ready
// with transparent size reporting and one-tap deletion.

const AUDIO_CACHE_NAME = "aurihour-audio-packs-v1";

export async function getCachedAudioSizeBytes(): Promise<number> {
  if (typeof caches === "undefined") return 0;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const keys = await cache.keys();
    let total = 0;
    for (const req of keys) {
      const res = await cache.match(req);
      if (!res) continue;
      const len = Number(res.headers.get("content-length") ?? "0");
      if (len > 0) {
        total += len;
      } else {
        total += (await res.clone().arrayBuffer()).byteLength;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export async function fetchAndCacheAudioUrl(url: string): Promise<Response | null> {
  try {
    if (typeof caches !== "undefined") {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) return hit;
      const res = await fetch(url);
      if (res.ok && (res.type === "basic" || res.type === "cors")) {
        await cache.put(url, res.clone());
      }
      return res;
    }
    return await fetch(url);
  } catch {
    return null;
  }
}

export async function clearCachedAudioPacks(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    return await caches.delete(AUDIO_CACHE_NAME);
  } catch {
    return false;
  }
}
