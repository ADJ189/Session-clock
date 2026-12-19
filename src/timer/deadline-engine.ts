// ── Framework-free Deadline Timer Engine ─────────────────────────────
// Stores wall-clock deadlines instead of relying on requestAnimationFrame ticks.
// Survives background throttling, device sleep, and page reloads without losing
// overshoot or double-advancing phases across tabs.

export type TimerPhase = "idle" | "focus" | "break" | "longBreak";

export interface TimerDurationsMs {
  focus: number;
  break: number;
  longBreak: number;
}

export interface DeadlineTimerSnapshot {
  schemaVersion: 1;
  sessionId: string;
  phase: TimerPhase;
  running: boolean;
  startedAt: number | null;
  deadlineAt: number | null;
  accumulatedMs: number;
  pausedAt: number | null;
  cycle: number;
  durationsMs: TimerDurationsMs;
  longBreakAfter: number;
  seq: number;
}

export type TimerEvent =
  | { type: "phaseStarted"; phase: TimerPhase; at: number; cycle: number }
  | { type: "phaseCompleted"; phase: TimerPhase; at: number; cycle: number }
  | { type: "paused"; at: number; accumulatedMs: number }
  | { type: "resumed"; at: number; deadlineAt: number }
  | { type: "reset"; at: number };

export type TimerListener = (event: TimerEvent, snapshot: DeadlineTimerSnapshot) => void;

const DEFAULT_DURATIONS: TimerDurationsMs = {
  focus: 25 * 60_000,
  break: 5 * 60_000,
  longBreak: 15 * 60_000,
};

let fallbackSessionSeq = 0;

export function createSessionId(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      let hex = "";
      for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i]!.toString(16).padStart(2, "0");
      }
      return `sc-${hex}`;
    }
  }
  fallbackSessionSeq += 1;
  return `sc-${Date.now().toString(36)}-${fallbackSessionSeq.toString(36)}`;
}

export function durationForPhase(phase: TimerPhase, d: TimerDurationsMs): number {
  if (phase === "break") return d.break;
  if (phase === "longBreak") return d.longBreak;
  return d.focus;
}

export function nextPhaseAfter(
  phase: TimerPhase,
  cycle: number,
  longBreakAfter: number,
): { phase: TimerPhase; cycle: number } {
  if (phase === "focus") {
    const nextCycle = cycle + 1;
    const isLong = longBreakAfter > 0 && nextCycle % longBreakAfter === 0;
    return { phase: isLong ? "longBreak" : "break", cycle: nextCycle };
  }
  return { phase: "focus", cycle };
}

/** Pure reconciliation function: advances through ALL elapsed phases without discarding overshoot. */
export function reconcileSnapshot(
  input: DeadlineTimerSnapshot,
  now: number,
): { snapshot: DeadlineTimerSnapshot; events: TimerEvent[] } {
  if (!input.running || input.phase === "idle" || input.deadlineAt === null) {
    return { snapshot: input, events: [] };
  }
  if (now < input.deadlineAt) {
    return { snapshot: input, events: [] };
  }

  let snap: DeadlineTimerSnapshot = {
    ...input,
    durationsMs: { ...input.durationsMs },
  };
  const events: TimerEvent[] = [];
  // Bound loop to prevent runaway in case of absurd clock jump (e.g. +10 years)
  const MAX_ADVANCES = 64;

  for (let i = 0; i < MAX_ADVANCES && snap.deadlineAt !== null && now >= snap.deadlineAt; i++) {
    const completedAt = snap.deadlineAt;
    events.push({ type: "phaseCompleted", phase: snap.phase, at: completedAt, cycle: snap.cycle });

    const next = nextPhaseAfter(snap.phase, snap.cycle, snap.longBreakAfter);
    const nextDur = durationForPhase(next.phase, snap.durationsMs);
    snap = {
      ...snap,
      phase: next.phase,
      cycle: next.cycle,
      startedAt: completedAt,
      deadlineAt: completedAt + nextDur,
      accumulatedMs: 0,
      pausedAt: null,
      seq: snap.seq + 1,
    };
    events.push({ type: "phaseStarted", phase: snap.phase, at: completedAt, cycle: snap.cycle });
  }

  return { snapshot: snap, events };
}

export function getRemainingMs(snapshot: DeadlineTimerSnapshot, now: number): number {
  if (snapshot.phase === "idle") return snapshot.durationsMs.focus;
  const dur = durationForPhase(snapshot.phase, snapshot.durationsMs);
  if (snapshot.running && snapshot.deadlineAt !== null) {
    return Math.max(0, snapshot.deadlineAt - now);
  }
  return Math.max(0, dur - snapshot.accumulatedMs);
}

export function getElapsedMs(snapshot: DeadlineTimerSnapshot, now: number): number {
  if (snapshot.phase === "idle") return 0;
  const dur = durationForPhase(snapshot.phase, snapshot.durationsMs);
  return Math.max(0, Math.min(dur, dur - getRemainingMs(snapshot, now)));
}

export class DeadlineTimerEngine {
  private snap: DeadlineTimerSnapshot;
  private listeners = new Set<TimerListener>();
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private nowFn: () => number;

  constructor(initial?: Partial<DeadlineTimerSnapshot>, nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
    this.snap = {
      schemaVersion: 1,
      sessionId: initial?.sessionId ?? createSessionId(),
      phase: initial?.phase ?? "idle",
      running: initial?.running ?? false,
      startedAt: initial?.startedAt ?? null,
      deadlineAt: initial?.deadlineAt ?? null,
      accumulatedMs: initial?.accumulatedMs ?? 0,
      pausedAt: initial?.pausedAt ?? null,
      cycle: initial?.cycle ?? 0,
      durationsMs: initial?.durationsMs ? { ...initial.durationsMs } : { ...DEFAULT_DURATIONS },
      longBreakAfter: initial?.longBreakAfter ?? 4,
      seq: initial?.seq ?? 0,
    };
    this.reconcile();
  }

  getSnapshot(): DeadlineTimerSnapshot {
    return { ...this.snap, durationsMs: { ...this.snap.durationsMs } };
  }

  subscribe(listener: TimerListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(events: TimerEvent[]): void {
    if (!events.length) return;
    const copy = this.getSnapshot();
    for (const ev of events) {
      for (const l of this.listeners) l(ev, copy);
    }
  }

  private schedule(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (!this.snap.running || this.snap.deadlineAt === null) return;
    const delay = Math.max(0, this.snap.deadlineAt - this.nowFn());
    // Cap setTimeout to 2^31-1 ms so long timers don't overflow in Node/browsers.
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.reconcile();
    }, Math.min(delay, 2_147_000_000));
  }

  start(phase: Exclude<TimerPhase, "idle"> = "focus"): void {
    const now = this.nowFn();
    const dur = durationForPhase(phase, this.snap.durationsMs);
    this.snap = {
      ...this.snap,
      sessionId: this.snap.phase === "idle" ? createSessionId() : this.snap.sessionId,
      phase,
      running: true,
      startedAt: now,
      deadlineAt: now + dur,
      accumulatedMs: 0,
      pausedAt: null,
      seq: this.snap.seq + 1,
    };
    this.schedule();
    this.emit([{ type: "phaseStarted", phase, at: now, cycle: this.snap.cycle }]);
  }

  pause(): void {
    if (!this.snap.running || this.snap.phase === "idle") return;
    const now = this.nowFn();
    this.reconcile(now);
    const elapsed = getElapsedMs(this.snap, now);
    this.snap = {
      ...this.snap,
      running: false,
      deadlineAt: null,
      accumulatedMs: elapsed,
      pausedAt: now,
      seq: this.snap.seq + 1,
    };
    this.schedule();
    this.emit([{ type: "paused", at: now, accumulatedMs: elapsed }]);
  }

  resume(): void {
    if (this.snap.running || this.snap.phase === "idle") return;
    const now = this.nowFn();
    const dur = durationForPhase(this.snap.phase, this.snap.durationsMs);
    const remaining = Math.max(0, dur - this.snap.accumulatedMs);
    const deadlineAt = now + remaining;
    this.snap = {
      ...this.snap,
      running: true,
      startedAt: now,
      deadlineAt,
      pausedAt: null,
      seq: this.snap.seq + 1,
    };
    this.schedule();
    this.emit([{ type: "resumed", at: now, deadlineAt }]);
  }

  reset(): void {
    const now = this.nowFn();
    this.snap = {
      ...this.snap,
      sessionId: createSessionId(),
      phase: "idle",
      running: false,
      startedAt: null,
      deadlineAt: null,
      accumulatedMs: 0,
      pausedAt: null,
      cycle: 0,
      seq: this.snap.seq + 1,
    };
    this.schedule();
    this.emit([{ type: "reset", at: now }]);
  }

  reconcile(now: number = this.nowFn()): TimerEvent[] {
    const { snapshot, events } = reconcileSnapshot(this.snap, now);
    this.snap = snapshot;
    this.schedule();
    this.emit(events);
    return events;
  }

  dispose(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.listeners.clear();
  }
}

/** Multi-tab mutual exclusion via Web Locks API (graceful pass-through fallback). */
export async function withTabLock<T>(name: string, fn: () => Promise<T> | T): Promise<T> {
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: { request: <R>(n: string, cb: () => Promise<R> | R) => Promise<R> } }) : undefined;
  if (nav?.locks?.request) {
    return nav.locks.request(name, fn);
  }
  return await fn();
}
