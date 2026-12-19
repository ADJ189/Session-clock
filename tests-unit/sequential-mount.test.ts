import { test } from "node:test";
import assert from "node:assert/strict";
import { createSerializedMounter } from "../src/app/services/sequential-mount.ts";

test("createSerializedMounter mounts only the latest overlapping async task", async () => {
  const mounter = createSerializedMounter();
  const events: string[] = [];
  let resolveFirst!: (c: string) => void;
  let resolveSecond!: (c: string) => void;

  const target = {} as HTMLElement;
  const p1 = mounter.run(
    {
      load: () => new Promise<string>((r) => { resolveFirst = r; }),
      mount: (c) => { events.push(`mount:${c}`); return c; },
      unmount: (i) => { events.push(`unmount:${String(i)}`); },
    },
    target,
  );
  const p2 = mounter.run(
    {
      load: () => new Promise<string>((r) => { resolveSecond = r; }),
      mount: (c) => { events.push(`mount:${c}`); return c; },
      unmount: (i) => { events.push(`unmount:${String(i)}`); },
    },
    target,
  );

  resolveSecond("second");
  await p2;
  resolveFirst("first");
  await p1;

  assert.deepEqual(events, ["mount:second"]);
  assert.equal(mounter.hasActive(), true);
  mounter.unmount();
  assert.deepEqual(events, ["mount:second", "unmount:second"]);
});
