import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WORK_MINUTES,
  BREAK_MINUTES,
  LONG_BREAK_MINUTES,
  LONG_BREAK_AFTER,
  parseHandoffMinutes,
  parseHandoffElapsed,
  parseHandoffCycles,
  isPomPhase,
} from "../src/app/utils/handoff.ts";

test("parseHandoffMinutes clamps integers to shared bounds and rejects invalid values", () => {
  assert.equal(parseHandoffMinutes("45", 25, WORK_MINUTES), 45);
  assert.equal(parseHandoffMinutes("999", 25, WORK_MINUTES), 180);
  assert.equal(parseHandoffMinutes("0", 25, WORK_MINUTES), 1);
  assert.equal(parseHandoffMinutes("12.5", 25, WORK_MINUTES), 25);
  assert.equal(parseHandoffMinutes("bad", 5, BREAK_MINUTES), 5);
  assert.equal(parseHandoffMinutes("200", 15, LONG_BREAK_MINUTES), 120);
  assert.equal(parseHandoffMinutes("20", 4, LONG_BREAK_AFTER), 12);
});

test("parseHandoffElapsed and parseHandoffCycles reject negative or fractional values", () => {
  assert.equal(parseHandoffElapsed("30000"), 30000);
  assert.equal(parseHandoffElapsed("-5", 100), 100);
  assert.equal(parseHandoffElapsed("1.2", 100), 100);
  assert.equal(parseHandoffCycles("3"), 3);
  assert.equal(parseHandoffCycles("-1", 2), 2);
});

test("isPomPhase validates allowed phases", () => {
  assert.equal(isPomPhase("work"), true);
  assert.equal(isPomPhase("break"), true);
  assert.equal(isPomPhase("longBreak"), true);
  assert.equal(isPomPhase("invalid"), false);
  assert.equal(isPomPhase(null), false);
});
