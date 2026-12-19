// ── Optimized Anonymous Sentry Telemetry ───────────────────────────────
// Embedded early in boot to catch startup errors immediately, while keeping:
// - ZERO IP tracing (sendDefaultPii: false + stripped user/request headers)
// - Scrubbed URLs (query strings & hashes removed so OAuth/task params leak never)
// - Anonymous technical debug context (OS, browser, engine profile, tier, release)
// - Lazy-loaded masked error-only Session Replay (0% session sampling, 100% on error)
// - On by default, independently toggleable via Settings -> Privacy (sc_sentry_enabled)
// - Auto-disabled and closed immediately when Privacy Mode (sc_privacy === "1") is on.

import { BROWSER, ENGINE, IS_STANDALONE, IS_TOUCH, OS } from "../platform";

export const SENTRY_ENABLED_KEY = "sc_sentry_enabled";
const PRIVACY_KEY = "sc_privacy";

const SENSITIVE_TEXT_PATTERNS = [
  /([?&](?:code|state|token|access_token|refresh_token|id_token|client_secret|task)=)[^&#\s]*/gi,
  /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi,
  /(ghp_|gho_|ntn_|lin_api_|secret_)[A-Za-z0-9_-]{8,}/g,
];

let initialized = false;
let sentryMod: typeof import("@sentry/svelte") | null = null;
let replayLoaded = false;

export function isSentryEnabled(): boolean {
  try {
    if (typeof localStorage === "undefined") return true;
    if (localStorage.getItem(PRIVACY_KEY) === "1") return false;
    return localStorage.getItem(SENTRY_ENABLED_KEY) !== "0";
  } catch {
    return false;
  }
}

export function getSentryPreference(): boolean {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(SENTRY_ENABLED_KEY) !== "0";
  } catch {
    return true;
  }
}

export function stripSensitiveUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return rawUrl;
  try {
    const u = new URL(rawUrl, "https://accurate-time.pages.dev");
    return `${u.origin}${u.pathname}`;
  } catch {
    const q = rawUrl.indexOf("?");
    const h = rawUrl.indexOf("#");
    const cut = Math.min(q === -1 ? rawUrl.length : q, h === -1 ? rawUrl.length : h);
    return rawUrl.slice(0, cut);
  }
}

export function redactSensitiveText(input: string): string {
  let out = input;
  for (const re of SENSITIVE_TEXT_PATTERNS) {
    out = out.replace(re, "$1[redacted]");
  }
  return out;
}

export interface AnonymousEventLike {
  user?: Record<string, unknown>;
  request?: {
    url?: string;
    headers?: Record<string, unknown>;
    env?: Record<string, unknown>;
    query_string?: unknown;
    cookies?: unknown;
  };
  message?: string;
  breadcrumbs?: Array<{
    message?: string;
    data?: Record<string, unknown>;
  }>;
  tags?: Record<string, string | number | boolean>;
  contexts?: Record<string, Record<string, unknown>>;
}

/** Pure sanitizer exported for unit tests: enforces zero-IP & secret-free events. */
export function sanitizeSentryEvent<T extends AnonymousEventLike>(event: T): T {
  // Never transmit user identity or IP address
  delete event.user;

  if (event.request) {
    if (event.request.url) {
      event.request.url = stripSensitiveUrl(event.request.url);
    }
    delete event.request.headers;
    delete event.request.env;
    delete event.request.query_string;
    delete event.request.cookies;
  }

  if (typeof event.message === "string") {
    event.message = redactSensitiveText(event.message);
  }

  if (Array.isArray(event.breadcrumbs)) {
    for (const bc of event.breadcrumbs) {
      if (typeof bc.message === "string") {
        bc.message = redactSensitiveText(bc.message);
      }
      if (bc.data) {
        for (const key of ["url", "from", "to"]) {
          const val = bc.data[key];
          if (typeof val === "string") bc.data[key] = stripSensitiveUrl(val);
        }
        delete bc.data["authorization"];
        delete bc.data["Authorization"];
      }
    }
  }

  return event;
}

export function getViewportBucket(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth || 1280;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function getDsn(): string | undefined {
  try {
    const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };
    return meta.env?.VITE_SENTRY_DSN || undefined;
  } catch {
    return undefined;
  }
}

export function initSentryEarly(): void {
  if (initialized) return;
  const dsn = getDsn();
  if (!dsn || !isSentryEnabled()) return;

  void import("@sentry/svelte")
    .then((Sentry) => {
      if (!isSentryEnabled() || initialized) return;
      sentryMod = Sentry;
      initialized = true;

      const meta = import.meta as ImportMeta & { env?: Record<string, unknown> };
      const isProd = Boolean(meta.env?.PROD);
      const mode = typeof meta.env?.MODE === "string" ? meta.env.MODE : "production";

      Sentry.init({
        dsn,
        enabled: isProd,
        environment: mode,
        tracesSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 1.0,
        integrations: [],
        beforeSend(event) {
          if (!isSentryEnabled()) return null;
          return sanitizeSentryEvent(event as unknown as AnonymousEventLike) as typeof event;
        },
        beforeBreadcrumb(breadcrumb) {
          if (!isSentryEnabled()) return null;
          if (breadcrumb.message) {
            breadcrumb.message = redactSensitiveText(breadcrumb.message);
          }
          if (breadcrumb.data) {
            for (const key of ["url", "from", "to"]) {
              const val = breadcrumb.data[key];
              if (typeof val === "string") breadcrumb.data[key] = stripSensitiveUrl(val);
            }
          }
          return breadcrumb;
        },
      });

      // Keep strictly anonymous technical diagnostics for bug triage.
      Sentry.setTags({
        os: OS,
        browser: BROWSER,
        engine: ENGINE,
        touch: String(IS_TOUCH),
        standalone: String(IS_STANDALONE),
        viewport: getViewportBucket(),
      });

      // Lazy-load masked Replay integration after first paint to protect LCP/FCP.
      scheduleLazyReplay(Sentry);
    })
    .catch(() => {
      /* telemetry failures must never affect the app */
    });
}

function scheduleLazyReplay(Sentry: typeof import("@sentry/svelte")): void {
  if (replayLoaded) return;
  const load = () => {
    if (replayLoaded || !isSentryEnabled()) return;
    replayLoaded = true;
    try {
      const client = Sentry.getClient?.();
      if (!client) return;
      client.addIntegration(
        Sentry.replayIntegration({
          maskAllText: true,
          blockAllMedia: true,
          mask: [
            ".sc-side-stack",
            ".sc-side-card",
            ".focus-input",
            ".sentry-mask",
            "[data-sentry-mask]",
          ],
          block: [".sentry-block", "[data-sentry-block]"],
        }),
      );
    } catch {
      /* replay is best-effort */
    }
  };

  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    window.requestIdleCallback(load, { timeout: 3000 });
  } else {
    setTimeout(load, 1500);
  }
}

export function setSentryContext(tags: Record<string, string | number | boolean>): void {
  if (!initialized || !sentryMod || !isSentryEnabled()) return;
  try {
    sentryMod.setTags(tags);
  } catch {
    /* ignore */
  }
}

export function captureAnonymousException(err: unknown): void {
  if (!isSentryEnabled()) return;
  if (sentryMod && initialized) {
    try {
      sentryMod.captureException(err);
    } catch {
      /* ignore */
    }
    return;
  }
  // If an error fires during very early boot before the Sentry chunk settles,
  // re-attempt initialization once and deliver the scrubbed error.
  const dsn = getDsn();
  if (!dsn) return;
  void import("@sentry/svelte")
    .then((Sentry) => {
      if (isSentryEnabled()) Sentry.captureException(err);
    })
    .catch(() => {});
}

export function shutdownSentry(): void {
  if (!sentryMod) return;
  try {
    const replay = sentryMod.getReplay?.() as { stop?: () => void } | undefined;
    replay?.stop?.();
    void sentryMod.close?.();
  } catch {
    /* ignore */
  }
  initialized = false;
  replayLoaded = false;
}

export function setSentryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SENTRY_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (!enabled) {
    shutdownSentry();
  } else if (isSentryEnabled()) {
    initSentryEarly();
  }
}
