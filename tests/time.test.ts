import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  dayEndMs,
  dayKeyAt,
  daysBetween,
  dayStartMs,
  mondayOf,
  splitByDay,
  weekdayOf,
  zonedParts,
  zonedTimeToMs,
} from "../src/lib/time";

const NY = "America/New_York";
const H = 4;
const iso = (s: string) => Date.parse(s);

test("zonedTimeToMs maps Eastern wall time to UTC", () => {
  assert.equal(zonedTimeToMs(2026, 12, 9, 4, 0, NY), iso("2026-12-09T09:00:00Z"));
  assert.equal(zonedTimeToMs(2027, 1, 7, 23, 59, NY), iso("2027-01-08T04:59:00Z"));
  assert.equal(zonedTimeToMs(2026, 7, 1, 4, 0, NY), iso("2026-07-01T08:00:00Z"));
});

test("day key flips at 4 AM, not midnight", () => {
  assert.equal(dayKeyAt(iso("2026-12-10T08:59:59Z"), NY, H), "2026-12-09"); // 3:59:59 AM Dec 10
  assert.equal(dayKeyAt(iso("2026-12-10T09:00:00Z"), NY, H), "2026-12-10"); // 4:00 AM Dec 10
  assert.equal(dayKeyAt(iso("2026-12-10T05:00:00Z"), NY, H), "2026-12-09"); // midnight
  assert.equal(dayKeyAt(iso("2026-12-10T05:00:00Z"), NY, 0), "2026-12-10"); // midnight with a midnight day start
});

test("late night session stays on one day", () => {
  const segs = splitByDay(iso("2026-12-10T03:30:00Z"), iso("2026-12-10T05:40:00Z"), NY, H); // 10:30 PM to 12:40 AM
  assert.deepEqual(
    segs.map((s) => s.day),
    ["2026-12-09"],
  );
});

test("session across 4 AM splits into two days", () => {
  // 2:30 AM to 5:30 AM Eastern on Dec 15
  const segs = splitByDay(iso("2026-12-15T07:30:00Z"), iso("2026-12-15T10:30:00Z"), NY, H);
  assert.equal(segs.length, 2);
  assert.equal(segs[0].day, "2026-12-14");
  assert.equal(segs[0].end - segs[0].start, 90 * 60_000);
  assert.equal(segs[1].day, "2026-12-15");
  assert.equal(segs[1].end - segs[1].start, 90 * 60_000);
});

test("multi-day session splits and sums back to its length", () => {
  const start = iso("2026-12-09T13:00:00Z");
  const end = iso("2026-12-11T15:00:00Z");
  const segs = splitByDay(start, end, NY, H);
  assert.deepEqual(
    segs.map((s) => s.day),
    ["2026-12-09", "2026-12-10", "2026-12-11"],
  );
  assert.equal(
    segs.reduce((a, s) => a + s.end - s.start, 0),
    end - start,
  );
  for (let i = 1; i < segs.length; i++) assert.equal(segs[i].start, segs[i - 1].end);
});

test("empty or reversed ranges give no segments", () => {
  const t = iso("2026-12-09T13:00:00Z");
  assert.deepEqual(splitByDay(t, t, NY, H), []);
  assert.deepEqual(splitByDay(t, t - 1, NY, H), []);
});

test("DST days are 23 and 25 hours long", () => {
  const spring = dayEndMs("2026-03-07", NY, H) - dayStartMs("2026-03-07", NY, H);
  assert.equal(spring, 23 * 3_600_000);
  const fall = dayEndMs("2026-10-31", NY, H) - dayStartMs("2026-10-31", NY, H);
  assert.equal(fall, 25 * 3_600_000);
});

test("wall time round-trips hourly for a year in several zones", () => {
  const zones = ["America/New_York", "America/Los_Angeles", "Europe/London", "Asia/Kolkata", "Australia/Lord_Howe", "UTC"];
  const from = iso("2026-01-01T00:00:00Z");
  for (const tz of zones) {
    for (let t = from; t < from + 366 * 86_400_000; t += 3_600_000 + 17 * 60_000) {
      const p = zonedParts(t, tz);
      const back = zonedTimeToMs(p.year, p.month, p.day, p.hour, p.minute, tz);
      const want = t - (t % 60_000);
      // Ambiguous fall-back hours may resolve to the earlier instant; both must read the same wall time.
      if (back !== want) {
        const q = zonedParts(back, tz);
        assert.deepEqual([q.year, q.month, q.day, q.hour, q.minute], [p.year, p.month, p.day, p.hour, p.minute], `${tz} ${new Date(t).toISOString()}`);
      }
    }
  }
});

test("day segments always land on the day their start belongs to", () => {
  const zones = [NY, "Asia/Kolkata", "Australia/Lord_Howe"];
  for (const tz of zones) {
    for (let t = iso("2026-01-01T00:00:00Z"); t < iso("2027-01-10T00:00:00Z"); t += 7 * 3_600_000 + 11 * 60_000) {
      const segs = splitByDay(t, t + 30 * 3_600_000, tz, H);
      for (const s of segs) {
        assert.equal(dayKeyAt(s.start, tz, H), s.day);
        assert.ok(s.end <= dayEndMs(s.day, tz, H));
        assert.ok(s.start >= dayStartMs(s.day, tz, H));
      }
    }
  }
});

test("calendar date helpers", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-12-09", 29), "2027-01-07");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(daysBetween("2026-12-09", "2027-01-07"), 29);
  assert.equal(weekdayOf("2026-12-09"), 3); // Wednesday
  assert.equal(mondayOf("2026-12-09"), "2026-12-07");
  assert.equal(mondayOf("2026-12-07"), "2026-12-07");
  assert.equal(mondayOf("2026-12-13"), "2026-12-07");
});
