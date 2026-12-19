import { test } from "node:test";
import assert from "node:assert/strict";
import { installDomStubs } from "./dom-stubs.ts";

installDomStubs();

const { buildExportPayload } = await import("../src/privacy.ts");

test("buildExportPayload excludes integrations, sc_int_* tokens, and client secrets", () => {
  localStorage.clear();
  localStorage.setItem("sc_last_theme", "aurora");
  localStorage.setItem("sc_focus_log", JSON.stringify([{ task: "Read", mins: 25 }]));
  localStorage.setItem("sc_int_spotify", "obfuscated-token-123");
  localStorage.setItem("sc_int_google", "obfuscated-google-456");
  localStorage.setItem("sc_google_client_secret", "super-secret");
  localStorage.setItem("sc_spotify_client_id", "cid-123");

  const payload = buildExportPayload();
  const serialized = JSON.stringify(payload);

  assert.equal(payload.integrations, undefined);
  assert.ok(!serialized.includes("obfuscated-token-123"));
  assert.ok(!serialized.includes("obfuscated-google-456"));
  assert.ok(!serialized.includes("super-secret"));
  assert.ok(!serialized.includes("cid-123"));
  assert.equal(payload.preferences?.sc_last_theme, "aurora");
  assert.ok(Array.isArray(payload.sessions?.sc_focus_log));
});
