import assert from "node:assert/strict";
import { test } from "node:test";
import { latestOpenStretch } from "../src/lib/calendar";
import type { WorkSession } from "../src/lib/stats";

const M = 60_000;
const H = 60 * M;
let id = 1;
const s = (start: number, end: number | null): WorkSession => ({ id: id++, userId: "alex", start, end, source: "clock", edited: false, note: null });

test("latestOpenStretch picks the newest uncovered hour before now", () => {
  const day = 0;
  const now = 12 * H;
  // Working since 10:00 after a block that ended at 9:00: the gap 9:00 to 10:00.
  assert.deepEqual(latestOpenStretch([s(5 * H, 9 * H), s(10 * H, null)], day, now, now, H), { start: 9 * H, end: 10 * H });
  // Back to back blocks: skip to the stretch before the first one, trimmed to an hour.
  assert.deepEqual(latestOpenStretch([s(5 * H, 9 * H + 40_000), s(9 * H + 50_000, null)], day, now, now, H), {
    start: 4 * H,
    end: 5 * H,
  });
  // Off the clock since 11:30: the last half hour.
  assert.deepEqual(latestOpenStretch([s(6 * H, 11.5 * H)], day, now, now, H), { start: 11.5 * H, end: 12 * H });
  // Nothing today yet: the hour ending now.
  assert.deepEqual(latestOpenStretch([], day, now, now, H), { start: 11 * H, end: 12 * H });
  // A sub-minute gap does not count; with everything covered there is no suggestion.
  assert.equal(latestOpenStretch([s(day, 6 * H), s(6 * H + 30_000, null)], day, now, now, H), null);
});
