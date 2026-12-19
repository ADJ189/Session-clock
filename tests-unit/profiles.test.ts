import { test } from "node:test";
import assert from "node:assert/strict";
import { installDomStubs } from "./dom-stubs.ts";

installDomStubs();

const {
  ENGINE_PROFILES,
  resolveEngineProfileId,
  computeSafeCanvasScale,
} = await import("../src/platform/profiles.ts");

test("resolveEngineProfileId maps every browser engine and OS family accurately", () => {
  assert.equal(resolveEngineProfileId("blink", "windows"), "blink-desktop");
  assert.equal(resolveEngineProfileId("gecko", "linux"), "gecko-desktop");
  assert.equal(resolveEngineProfileId("webkit", "macos"), "webkit-desktop");
  assert.equal(resolveEngineProfileId("blink", "android"), "blink-mobile");
  assert.equal(resolveEngineProfileId("webkit", "ios"), "webkit-mobile");
  assert.equal(resolveEngineProfileId("blink", "ipados"), "webkit-mobile");
});

test("WebKit mobile enforces Jetsam-safe maxPixels <= 1.1M and zero haptics", () => {
  const p = ENGINE_PROFILES["webkit-mobile"];
  assert.ok(p.maxPixels <= 1_100_000);
  assert.equal(p.hapticsSupported, false);
  assert.equal(p.disallowCanvasFilter, true);
  assert.equal(p.mobileShell, true);
});

test("computeSafeCanvasScale caps retina backing stores within engine maxPixels", () => {
  const p = ENGINE_PROFILES["webkit-mobile"];
  const scale = computeSafeCanvasScale(1024, 1366, 3, p);
  const area = 1024 * 1366 * scale * scale;
  assert.ok(area <= p.maxPixels + 1, `Expected area ${area} <= ${p.maxPixels}`);
});
