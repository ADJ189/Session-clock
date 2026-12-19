// Live Tab Title countdown, SVG Favicon progress ring, and Chromium
// Document Picture-in-Picture floating mini-world clock (with safe no-op fallback).

import { getEngineProfile } from "../../platform/profiles";

let originalTitle: string | null = null;
let pipWin: Window | null = null;

export function updateLiveTabTitle(
  label: string | null,
  brandName = "Aurihour",
): void {
  if (typeof document === "undefined") return;
  if (originalTitle === null) originalTitle = document.title;
  if (!label) {
    document.title = originalTitle || brandName;
    return;
  }
  document.title = `${label} · ${brandName}`;
}

export function updateFaviconProgress(progress01: number, accent = "#7cf7c4"): void {
  if (typeof document === "undefined") return;
  const clamped = Math.max(0, Math.min(1, progress01));
  const r = 13;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#06030f"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="3"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 16 16)" stroke-linecap="round"/></svg>`;
  const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = href;
}

export function supportsDocumentPiP(): boolean {
  if (typeof window === "undefined") return false;
  return getEngineProfile().documentPiP && "documentPictureInPicture" in window;
}

interface DocPiPApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
  window: Window | null;
}

export async function toggleMiniClockPiP(timeText: string, accent = "#7cf7c4"): Promise<boolean> {
  if (!supportsDocumentPiP()) return false;
  const api = (window as Window & { documentPictureInPicture?: DocPiPApi }).documentPictureInPicture;
  if (!api) return false;

  if (api.window) {
    api.window.close();
    pipWin = null;
    return false;
  }

  try {
    pipWin = await api.requestWindow({ width: 280, height: 140 });
    const doc = pipWin.document;
    doc.body.style.cssText =
      "margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#06030f;color:#f6f2ff;font-family:system-ui,sans-serif;";
    const label = doc.createElement("div");
    label.textContent = "AURIHOUR";
    label.style.cssText = `font-size:10px;letter-spacing:0.18em;color:${accent};margin-bottom:6px;`;
    const timer = doc.createElement("div");
    timer.id = "ahPipTimer";
    timer.textContent = timeText;
    timer.style.cssText = "font-size:40px;font-weight:600;font-variant-numeric:tabular-nums;";
    doc.body.append(label, timer);
    pipWin.addEventListener("pagehide", () => {
      pipWin = null;
    });
    return true;
  } catch {
    pipWin = null;
    return false;
  }
}

export function syncMiniClockPiP(timeText: string): void {
  if (!pipWin || pipWin.closed) return;
  const el = pipWin.document.getElementById("ahPipTimer");
  if (el) el.textContent = timeText;
}
