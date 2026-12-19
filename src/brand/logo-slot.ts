// Swappable brand asset contract for the Aurihour rebrand.
// Drop generated logo files into public/brand/ and flip USE_CUSTOM_BRAND_ASSETS
// to true — splash, header, manifest, favicon, and OG preview stay in sync.

export const BRAND = {
  name: "Aurihour",
  legacyName: "Session Clock",
  tagline: "Every focus session is a world.",
  canonicalOrigin: "https://accurate-time.pages.dev",
  palette: {
    deepInk: "#06030F",
    auroraViolet: "#8B7CFF",
    focusMint: "#7CF7C4",
    horizonAmber: "#FFB86B",
    moonWhite: "#F6F2FF",
  },
  assets: {
    logoMark: "/brand/logo-mark.svg",
    splashMark: "/brand/splash-mark.svg",
    icon192: "/brand/icon-192.png",
    icon512: "/brand/icon-512.png",
    iconMaskable512: "/brand/icon-maskable-512.png",
    ogPreview: "/brand/og-preview.png",
  },
  fallbackAssets: {
    icon192: "/icon-192.png",
    icon512: "/icon-512.png",
    splashBase: "/splash-base.png",
    splashTriangle: "/splash-triangle.png",
    ogPreview: "/og-preview.svg",
  },
} as const;
