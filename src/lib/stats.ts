import { CHALLENGE, GOAL_MS } from "./config";
import {
  addDays,
  dayEndMs,
  dayKeyAt,
  daysBetween,
  dayStartMs,
  splitByDay,
  type DayKey,
  type DaySegment,
} from "./time";

export interface WorkSession {
  id: number;
  userId: string;
  start: number;
  /** null while clocked in */
  end: number | null;
  source: "clock" | "manual";
  edited: boolean;
  /** what got done, written when clocking out (or later); null when there's none */
  note: string | null;
}

export interface Person {
  id: string;
  name: string;
}

const TZ = CHALLENGE.timeZone;
const H = CHALLENGE.dayStartHour;

export const FIRST_DAY: DayKey = CHALLENGE.start;
export const LAST_DAY: DayKey = addDays(CHALLENGE.start, CHALLENGE.days - 1);

export const dayKeyOf = (ms: number): DayKey => dayKeyAt(ms, TZ, H);
export const startOfDay = (key: DayKey): number => dayStartMs(key, TZ, H);
export const endOfDay = (key: DayKey): number => dayEndMs(key, TZ, H);

export function challengeDays(): DayKey[] {
  return Array.from({ length: CHALLENGE.days }, (_, i) => addDays(FIRST_DAY, i));
}

/** 1 to 30 inside the challenge, otherwise null. */
export function challengeDayNumber(key: DayKey): number | null {
  const n = daysBetween(FIRST_DAY, key) + 1;
  return n >= 1 && n <= CHALLENGE.days ? n : null;
}

export type Phase = "before" | "during" | "after";

export function phaseAt(now: number): Phase {
  const key = dayKeyOf(now);
  if (daysBetween(FIRST_DAY, key) < 0) return "before";
  if (daysBetween(LAST_DAY, key) > 0) return "after";
  return "during";
}

export const sessionEnd = (s: WorkSession, now: number) => s.end ?? Math.max(now, s.start);

export interface SessionSegment extends DaySegment {
  session: WorkSession;
}

// Finished sessions never change shape, so their day splits are cached.
const splitCache = new Map<string, DaySegment[]>();

function splitSession(s: WorkSession, now: number): DaySegment[] {
  if (s.end === null) return splitByDay(s.start, sessionEnd(s, now), TZ, H);
  const key = `${s.start}:${s.end}`;
  let segs = splitCache.get(key);
  if (!segs) {
    segs = splitByDay(s.start, s.end, TZ, H);
    if (splitCache.size > 5000) splitCache.clear();
    splitCache.set(key, segs);
  }
  return segs;
}

export function segmentsOf(sessions: WorkSession[], now: number): SessionSegment[] {
  const out: SessionSegment[] = [];
  for (const s of sessions) {
    for (const seg of splitSession(s, now)) out.push({ ...seg, session: s });
  }
  return out;
}

/** Worked ms per day for one person. */
export function totalsByDay(sessions: WorkSession[], userId: string, now: number): Map<DayKey, number> {
  const totals = new Map<DayKey, number>();
  for (const seg of segmentsOf(
    sessions.filter((s) => s.userId === userId),
    now,
  )) {
    totals.set(seg.day, (totals.get(seg.day) ?? 0) + (seg.end - seg.start));
  }
  return totals;
}

export interface Summary {
  todayKey: DayKey;
  today: number;
  active: WorkSession | null;
  /** Worked ms inside the 30 challenge days. */
  total: number;
  daysHit: number;
  /** Challenge days that are fully over. */
  daysDone: number;
  streak: number;
  /** When today's total crossed the goal, if it has. */
  goalHitAt: number | null;
  /** When the goal will be hit if the running session keeps going. */
  projectedGoalAt: number | null;
  totals: Map<DayKey, number>;
}

export function summarize(sessions: WorkSession[], userId: string, now: number): Summary {
  const mine = sessions.filter((s) => s.userId === userId);
  const totals = totalsByDay(mine, userId, now);
  const todayKey = dayKeyOf(now);
  const today = totals.get(todayKey) ?? 0;
  const active = mine.find((s) => s.end === null) ?? null;

  let total = 0;
  let daysHit = 0;
  for (const [key, ms] of totals) {
    if (challengeDayNumber(key) === null || daysBetween(todayKey, key) > 0) continue;
    total += ms;
    if (ms >= GOAL_MS) daysHit++;
  }

  const daysDone = Math.max(0, Math.min(CHALLENGE.days, daysBetween(FIRST_DAY, todayKey)));

  // Streak: consecutive goal days ending today (if today is already done) or yesterday.
  let cursor = daysBetween(LAST_DAY, todayKey) > 0 ? LAST_DAY : todayKey;
  if (cursor === todayKey && today < GOAL_MS) cursor = addDays(todayKey, -1);
  let streak = 0;
  while (challengeDayNumber(cursor) !== null && (totals.get(cursor) ?? 0) >= GOAL_MS) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  let goalHitAt: number | null = null;
  if (today >= GOAL_MS) {
    const todaySegs = segmentsOf(mine, now)
      .filter((s) => s.day === todayKey)
      .sort((a, b) => a.start - b.start);
    let acc = 0;
    for (const seg of todaySegs) {
      const len = seg.end - seg.start;
      if (acc + len >= GOAL_MS) {
        goalHitAt = seg.start + (GOAL_MS - acc);
        break;
      }
      acc += len;
    }
  }

  const projectedGoalAt = active && today < GOAL_MS ? now + (GOAL_MS - today) : null;

  return { todayKey, today, active, total, daysHit, daysDone, streak, goalHitAt, projectedGoalAt, totals };
}

export function sumDays(totals: Map<DayKey, number>, keys: DayKey[]): number {
  return keys.reduce((acc, k) => acc + (totals.get(k) ?? 0), 0);
}
