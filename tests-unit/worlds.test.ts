import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveWorldId,
  adaptLegacyThemeToWorld,
  computeContrastRatio,
  recommendedScrimOpacity,
} from "../src/worlds/legacy-adapter.ts";

test("resolveWorldId maps legacy franchise theme IDs to IP-safe Cinematic Worlds", () => {
  assert.equal(resolveWorldId("breakingbad"), "desert-chemistry");
  assert.equal(resolveWorldId("strangerthings"), "1983-signal");
  assert.equal(resolveWorldId("ferrari"), "scarlet-gp");
  assert.equal(resolveWorldId("aurora"), "aurora");
});

test("computeContrastRatio and recommendedScrimOpacity enforce readable clock scrims", () => {
  assert.ok(computeContrastRatio("#ffffff", "#000000") > 20);
  assert.equal(recommendedScrimOpacity("#ffffff", "#000000"), 0);
  assert.ok(recommendedScrimOpacity("#777777", "#888888") >= 0.42);
});

test("adaptLegacyThemeToWorld produces schemaVersion 2 WorldManifestV2 without franchise name", () => {
  const world = adaptLegacyThemeToWorld({
    id: "breakingbad",
    name: "Breaking Bad",
    cat: "tv",
    font: "'Bebas Neue',cursive",
    bgType: "breakingbad",
    baseBg: ["#040900", "#090e00", "#030700"],
    overlay: "none",
    vignette: "none",
    text: "#e8f8c0",
    accent: "#7ec800",
    accent2: "#b8f040",
    track: "rgba(0,0,0,0.1)",
    btnBg: "rgba(0,0,0,0.1)",
    btnFg: "#e8f8c0",
    pill: "rgba(0,0,0,0.1)",
    panel: "rgba(0,0,0,0.8)",
    glow: "none",
    hdr: true,
    grain: true,
    scanlines: false,
    lb: true,
    isMedia: true,
  });

  assert.equal(world.schemaVersion, 2);
  assert.equal(world.id, "desert-chemistry");
  assert.equal(world.legacyId, "breakingbad");
  assert.equal(world.name, "Desert Chemistry");
  assert.equal(world.rights.basis, "original");
});
