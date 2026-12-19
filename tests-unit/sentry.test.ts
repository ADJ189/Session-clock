import { test } from "node:test";
import assert from "node:assert/strict";
import { installDomStubs } from "./dom-stubs.ts";

installDomStubs();

const {
  stripSensitiveUrl,
  redactSensitiveText,
  sanitizeSentryEvent,
  isSentryEnabled,
  setSentryEnabled,
  SENTRY_ENABLED_KEY,
} = await import("../src/telemetry/sentry.ts");

test("stripSensitiveUrl drops OAuth query strings and hashes", () => {
  assert.equal(
    stripSensitiveUrl("https://accurate-time.pages.dev/?code=abc123&state=xyz#frag"),
    "https://accurate-time.pages.dev/",
  );
  assert.equal(
    stripSensitiveUrl("https://accurate-time.pages.dev/app?task=secret+plan"),
    "https://accurate-time.pages.dev/app",
  );
});

test("redactSensitiveText scrubs tokens, OAuth params, and bearer headers", () => {
  const input =
    "GET /?code=secretcode&state=s123 Authorization: Bearer eyJhbGciOi.abc ghp_1234567890abcdef";
  const out = redactSensitiveText(input);
  assert.ok(!out.includes("secretcode"));
  assert.ok(!out.includes("s123"));
  assert.ok(!out.includes("eyJhbGciOi"));
  assert.ok(!out.includes("ghp_1234567890abcdef"));
});

test("sanitizeSentryEvent strips user/IP, headers, cookies, query strings while keeping technical tags", () => {
  const cleaned = sanitizeSentryEvent({
    user: { id: "u1", ip_address: "203.0.113.7" },
    request: {
      url: "https://accurate-time.pages.dev/?code=secret&state=st",
      headers: { Authorization: "Bearer xyz", Cookie: "a=b" },
      env: { REMOTE_ADDR: "203.0.113.7" },
      query_string: "code=secret",
      cookies: "a=b",
    },
    message: "Failed with ?token=topsecret",
    breadcrumbs: [
      {
        message: "navigated with ?task=my-diary",
        data: { url: "https://accurate-time.pages.dev/?code=1", authorization: "secret" },
      },
    ],
    tags: { browser: "chrome", os: "android", engine: "blink" },
  });

  assert.equal(cleaned.user, undefined);
  assert.equal(cleaned.request?.url, "https://accurate-time.pages.dev/");
  assert.equal(cleaned.request?.headers, undefined);
  assert.equal(cleaned.request?.env, undefined);
  assert.equal(cleaned.request?.query_string, undefined);
  assert.equal(cleaned.request?.cookies, undefined);
  assert.ok(!cleaned.message?.includes("topsecret"));
  assert.ok(!cleaned.breadcrumbs?.[0]?.message?.includes("my-diary"));
  assert.equal(cleaned.breadcrumbs?.[0]?.data?.url, "https://accurate-time.pages.dev/");
  assert.equal(cleaned.breadcrumbs?.[0]?.data?.authorization, undefined);
  assert.equal(cleaned.tags?.browser, "chrome");
  assert.equal(cleaned.tags?.engine, "blink");
});

test("Sentry toggle is on by default, respects user opt-out and Privacy Mode", () => {
  localStorage.clear();
  assert.equal(isSentryEnabled(), true);

  setSentryEnabled(false);
  assert.equal(localStorage.getItem(SENTRY_ENABLED_KEY), "0");
  assert.equal(isSentryEnabled(), false);

  setSentryEnabled(true);
  assert.equal(isSentryEnabled(), true);

  localStorage.setItem("sc_privacy", "1");
  assert.equal(isSentryEnabled(), false);
  localStorage.removeItem("sc_privacy");
});
