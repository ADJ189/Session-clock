import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DeadlineTimerEngine,
  reconcileSnapshot,
  getRemainingMs,
  type DeadlineTimerSnapshot,
} from "../src/timer/deadline-engine.ts";

test("reconcileSnapshot advances across multiple missed Pomodoro phases without losing overshoot", () => {
  const start = 1_000_000;
  const initial: DeadlineTimerSnapshot = {
    schemaVersion: 1,
    sessionId: "s1",
    phase: "focus",
    running: true,
    startedAt: start,
    deadlineAt: start + 25 * 60_000,
    accumulatedMs: 0,
    pausedAt: null,
    cycle: 0,
    durationsMs: {
      focus: 25 * 60_000,
      break: 5 * 60_000,
      longBreak: 15 * 60_000,
    },
    longBreakAfter: 4,
    seq: 1,
  };

  // Sleep for 65 minutes -> 25m focus (c1) + 5m break + 25m focus (c2) + 5m break + 5m into focus #3
  const after65 = start + 65 * 60_000;
  const { snapshot, events } = reconcileSnapshot(initial, after65);

  assert.equal(snapshot.phase, "focus");
  assert.equal(snapshot.cycle, 2);
  assert.equal(events.filter((e) => e.type === "phaseCompleted").length, 4);
  assert.equal(getRemainingMs(snapshot, after65), 20 * 60_000);
});

test("DeadlineTimerEngine pause/resume preserves accumulated elapsed time", () => {
  let now = 10_000;
  const engine = new DeadlineTimerEngine(
    {
      durationsMs: { focus: 1000, break: 500, longBreak: 1500 },
      longBreakAfter: 2,
    },
    () => now,
  );
  engine.start("focus");
  now += 400;
  engine.pause();
  const paused = engine.getSnapshot();
  assert.equal(paused.running, false);
  assert.equal(paused.accumulatedMs, 400);
  assert.equal(getRemainingMs(paused, now + 9999), 600);

  now += 5000;
  engine.resume();
  const resumed = engine.getSnapshot();
  assert.equal(resumed.running, true);
  assert.equal(resumed.deadlineAt, now + 600);
  engine.dispose();
});
