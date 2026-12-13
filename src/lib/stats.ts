import { TIME_ZONE as TZ, goalMs, type Rules } from "./config";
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
  color: number;
  leftAt: number | null;
}

const H = 0;
export const lastDay = (rules: Rules) => addDays(rules.start, rules.days - 1);
export const dayKeyOf = (ms: number): DayKey => dayKeyAt(ms, TZ, H);
export const startOfDay = (key: DayKey): number => dayStartMs(key, TZ, H);
export const endOfDay = (key: DayKey): number => dayEndMs(key, TZ, H);

export function challengeDayNumber(key: DayKey, rules: Rules): number | null {
  const n = daysBetween(rules.start, key) + 1;
  return n >= 1 && n <= rules.days ? n : null;
}

export type Phase = "before" | "during" | "after";

export function phaseAt(now: number, rules: Rules): Phase {
  const key = dayKeyOf(now);
  return key < rules.start ? "before" : key > lastDay(rules) ? "after" : "during";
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
  /** Worked ms inside the challenge window. */
  total: number;
  daysHit: number;
  /** Challenge days that are fully over. */
  daysDone: number;
  streak: number;
  frozen: Set<DayKey>;
  freezesLeft: number;
  /** When today's total crossed the goal, if it has. */
  goalHitAt: number | null;
  /** When the goal will be hit if the running session keeps going. */
  projectedGoalAt: number | null;
  totals: Map<DayKey, number>;
}

export function summarize(sessions: WorkSession[], userId: string, now: number, rules: Rules): Summary {
  const goal = goalMs(rules);
  const mine = sessions.filter((s) => s.userId === userId);
  const totals = totalsByDay(mine, userId, now);
  const todayKey = dayKeyOf(now);
  const today = totals.get(todayKey) ?? 0;
  const active = mine.find((s) => s.end === null) ?? null;

  const daysDone = Math.max(0, Math.min(rules.days, daysBetween(rules.start, todayKey)));
  let total = 0;
  let daysHit = 0;
  let streak = 0;
  const frozen = new Set<DayKey>();
  // Replay closed days in order. Corrections automatically return or move a freeze.
  for (let i = 0; i < Math.min(daysDone + 1, rules.days); i++) {
    const day = addDays(rules.start, i);
    if (day > todayKey) break;
    const ms = totals.get(day) ?? 0;
    total += ms;
    if (ms >= goal) {
      daysHit++;
      streak++;
    } else if (day < todayKey) {
      if (streak > 0 && frozen.size < rules.freezes) frozen.add(day);
      else streak = 0;
    }
  }
  const freezesLeft = rules.freezes - frozen.size;

  let goalHitAt: number | null = null;
  if (today >= goal) {
    const todaySegs = segmentsOf(mine, now)
      .filter((s) => s.day === todayKey)
      .sort((a, b) => a.start - b.start);
    let acc = 0;
    for (const seg of todaySegs) {
      const len = seg.end - seg.start;
      if (acc + len >= goal) {
        goalHitAt = seg.start + (goal - acc);
        break;
      }
      acc += len;
    }
  }

  const projectedGoalAt = active && today < goal ? now + (goal - today) : null;

  return { todayKey, today, active, total, daysHit, daysDone, streak, frozen, freezesLeft, goalHitAt, projectedGoalAt, totals };
}

export function sumDays(totals: Map<DayKey, number>, keys: DayKey[]): number {
  return keys.reduce((acc, k) => acc + (totals.get(k) ?? 0), 0);
}
