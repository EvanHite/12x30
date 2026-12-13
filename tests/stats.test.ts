import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR_MS, DEFAULTS, goalMs } from "../src/lib/config";
import { fmtClock, fmtClockShort, fmtDuration, fmtHours, fmtTimer, toLocalInput } from "../src/lib/format";
import { challengeDayNumber as dayNumber, lastDay, phaseAt as getPhase, summarize as stats, totalsByDay, type WorkSession } from "../src/lib/stats";
import { addDays, zonedTimeToMs } from "../src/lib/time";

const FIRST_DAY = "2027-01-01";
const rules = { ...DEFAULTS, start: FIRST_DAY, freezes: 0 };
const GOAL_MS = goalMs(rules);
const LAST_DAY = lastDay(rules);
const phaseAt = (now: number) => getPhase(now, rules);
const challengeDayNumber = (day: string) => dayNumber(day, rules);
const summarize = (sessions: WorkSession[], id: string, now: number) => stats(sessions, id, now, rules);

const NY = "America/New_York";

/** Local Eastern time on challenge day n. */
function at(n: number, hh: number, mm = 0): number {
  const key = addDays(FIRST_DAY, n - 1);
  const [y, m, d] = key.split("-").map(Number);
  return zonedTimeToMs(y, m, d, hh, mm, NY);
}

let nextId = 1;
const s = (userId: string, start: number, end: number | null): WorkSession => ({
  id: nextId++,
  userId,
  start,
  end,
  source: "clock",
  edited: false,
  note: null,
});

test("challenge window and phases", () => {
  assert.equal(LAST_DAY, addDays(FIRST_DAY, 29));
  assert.equal(challengeDayNumber(FIRST_DAY), 1);
  assert.equal(challengeDayNumber(LAST_DAY), 30);
  assert.equal(challengeDayNumber(addDays(FIRST_DAY, -1)), null);
  assert.equal(challengeDayNumber(addDays(LAST_DAY, 1)), null);
  assert.equal(phaseAt(at(0, 23, 59)), "before");
  assert.equal(phaseAt(at(1, 0, 0)), "during");
  assert.equal(phaseAt(at(30, 23, 59)), "during");
  assert.equal(phaseAt(at(31, 0, 0)), "after");
});

test("today counts a running session up to now", () => {
  const now = at(3, 15, 30);
  const sessions = [s("alex", at(3, 8), at(3, 12)), s("alex", at(3, 13), null)];
  const sum = summarize(sessions, "alex", now);
  assert.equal(sum.today, 4 * HOUR_MS + 2.5 * HOUR_MS);
  assert.ok(sum.active);
  assert.equal(sum.projectedGoalAt, now + GOAL_MS - sum.today);
  assert.equal(sum.goalHitAt, null);
});

test("sessions before day 1 do not count toward the challenge", () => {
  const now = at(1, 10);
  const sessions = [s("alex", at(0, 18), at(0, 22)), s("alex", at(1, 6), at(1, 9))];
  const sum = summarize(sessions, "alex", now);
  assert.equal(sum.total, 3 * HOUR_MS);
  assert.equal(sum.today, 3 * HOUR_MS);
});

test("streak, days hit and days done", () => {
  const full = (n: number) => s("sam", at(n, 8), at(n, 20, 30)); // 12.5h
  const short = (n: number) => s("sam", at(n, 8), at(n, 15)); // 7h
  const sessions = [full(1), full(2), full(3), short(4), full(5), full(6), short(7)];
  const now = at(7, 16);
  const sum = summarize(sessions, "sam", now);
  assert.equal(sum.daysDone, 6);
  assert.equal(sum.daysHit, 5);
  assert.equal(sum.streak, 2, "today is unfinished, so the streak counts through yesterday");

  const done = summarize([...sessions, s("sam", at(7, 15, 30), at(7, 21))], "sam", at(7, 22));
  assert.equal(done.streak, 3, "today already hit, so it extends the streak");
  assert.ok(done.goalHitAt);
  assert.equal(done.goalHitAt, at(7, 20, 30), "7h before 3 PM, then 5h more from 3:30 PM");
});

test("streak breaks on a missed day and ignores the day before day 1", () => {
  const sessions = [s("alex", at(0, 8), at(0, 21)), s("alex", at(1, 8), at(1, 21)), s("alex", at(3, 8), at(3, 21))];
  assert.equal(summarize(sessions, "alex", at(4, 9)).streak, 1);
  assert.equal(summarize(sessions, "alex", at(2, 9)).streak, 1);
});

test("a session past midnight splits at midnight", () => {
  const sessions = [s("alex", at(2, 14), at(3, 2))]; // 2 PM to 2 AM next morning
  const totals = totalsByDay(sessions, "alex", at(3, 10));
  assert.equal(totals.get(addDays(FIRST_DAY, 1)), 10 * HOUR_MS);
  assert.equal(totals.get(addDays(FIRST_DAY, 2)), 2 * HOUR_MS);
});

test("after the challenge, totals freeze and the streak ends at day 30", () => {
  const sessions = [s("alex", at(29, 8), at(29, 21)), s("alex", at(30, 8), at(30, 21)), s("alex", at(31, 8), at(31, 21))];
  const sum = summarize(sessions, "alex", at(32, 12));
  assert.equal(sum.daysDone, 30);
  assert.equal(sum.total, 26 * HOUR_MS);
  assert.equal(sum.streak, 2);
});

test("formatting", () => {
  assert.equal(fmtDuration(7 * HOUR_MS + 41 * 60_000 + 59_000), "7h 41m");
  assert.equal(fmtDuration(41 * 60_000), "41m");
  assert.equal(fmtDuration(12 * HOUR_MS), "12h");
  assert.equal(fmtTimer(7 * HOUR_MS + 41 * 60_000 + 9_000), "7:41:09");
  assert.equal(fmtHours(11.96 * HOUR_MS), "11.9");
  assert.equal(fmtHours(131 * HOUR_MS + 20 * 60_000), "131.3");
  assert.equal(fmtClock(at(12, 8, 12)), "8:12 AM");
  assert.equal(fmtClockShort(at(12, 8, 12)), "8:12a");
  assert.equal(fmtClockShort(at(12, 12, 0)), "12p");
  assert.equal(toLocalInput(at(12, 20, 5)), `${addDays(FIRST_DAY, 11)}T20:05`);
  assert.equal(toLocalInput(at(12, 0, 5)), `${addDays(FIRST_DAY, 11)}T00:05`);
});

test("freezes protect a real streak without counting missed days or spending on the current day", () => {
  const rules = { start: FIRST_DAY, goalMinutes: 90, days: 8, freezes: 2 };
  const hit = (day: number) => s("a", at(day, 8), at(day, 9, 30));
  const work = [hit(2), hit(5)];
  const result = (day: number) => stats(work,"a",at(day,12),rules);
  assert.equal(result(2).freezesLeft,2);
  assert.equal(result(3).freezesLeft,2);
  assert.deepEqual([...result(5).frozen], [addDays(FIRST_DAY, 2),addDays(FIRST_DAY, 3)]);
  assert.equal(result(5).streak,2);
  assert.equal(result(5).daysHit,2);
  assert.equal(result(5).total,3*HOUR_MS);
  assert.equal(result(6).streak,2);
  assert.equal(result(7).streak,0);
  work.push(hit(3));
  assert.equal(result(5).freezesLeft,1);
  assert.equal(result(7).streak,3);
  assert.equal(result(7).freezesLeft,0);
  assert.equal(result(12).daysDone,8);
  assert.equal(result(12).streak,0);
});
