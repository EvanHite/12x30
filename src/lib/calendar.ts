import { CHALLENGE, GOAL_MS } from "./config";
import { endOfDay, FIRST_DAY, LAST_DAY, segmentsOf, sessionEnd, startOfDay, type WorkSession } from "./stats";
import { addDays, daysBetween, mondayOf, type DayKey } from "./time";

export interface Block {
  key: string;
  session: WorkSession;
  /** fraction of the day column, 0 at the day start hour */
  top: number;
  height: number;
  start: number;
  end: number;
  /** this piece ends at "now" of a session that is still clocked in */
  running: boolean;
  /** this piece is the tail of a session that began the day before */
  continued: boolean;
  /** the session goes on past the end of this day */
  carries: boolean;
}

export interface DayLane {
  blocks: Block[];
  total: number;
  /** when the running total for the day reached the goal */
  crossing: number | null;
}

/** One person's sessions laid out per challenge-time day. */
export function lanesFor(userId: string, sessions: WorkSession[], now: number): Map<DayKey, DayLane> {
  const lanes = new Map<DayKey, DayLane>();
  const segs = segmentsOf(
    sessions.filter((s) => s.userId === userId),
    now,
  ).sort((a, b) => a.start - b.start);
  for (const seg of segs) {
    let lane = lanes.get(seg.day);
    if (!lane) {
      lane = { blocks: [], total: 0, crossing: null };
      lanes.set(seg.day, lane);
    }
    const d0 = startOfDay(seg.day);
    const len = endOfDay(seg.day) - d0;
    const piece = seg.end - seg.start;
    if (lane.crossing === null && lane.total + piece >= GOAL_MS) lane.crossing = seg.start + (GOAL_MS - lane.total);
    lane.total += piece;
    lane.blocks.push({
      key: `${seg.session.id}-${seg.day}`,
      session: seg.session,
      top: (seg.start - d0) / len,
      height: piece / len,
      start: seg.start,
      end: seg.end,
      running: seg.session.end === null && seg.end >= now - 1000,
      continued: seg.start > seg.session.start,
      carries: seg.end < sessionEnd(seg.session, now) - 1000,
    });
  }
  return lanes;
}

/** Where a time sits in a day column (0 to 1), or null if it falls outside that day. */
export function dayFraction(day: DayKey, t: number): number | null {
  const d0 = startOfDay(day);
  const d1 = endOfDay(day);
  return t >= d0 && t < d1 ? (t - d0) / (d1 - d0) : null;
}

export const weekOf = (monday: DayKey): DayKey[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** Time axis labels every 2 hours from the day start through the next day start. */
export const AXIS = Array.from({ length: 13 }, (_, i) => {
  const hour = (CHALLENGE.dayStartHour + i * 2) % 24;
  return {
    at: i / 12,
    minutes: i * 120,
    label: `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`,
    midnight: hour === 0,
  };
});

/** Monday-first days covering the whole challenge (5 weeks). */
export function challengeGridDays(): DayKey[] {
  const days: DayKey[] = [];
  for (let d = mondayOf(FIRST_DAY); daysBetween(d, LAST_DAY) >= 0 || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  return days;
}

/**
 * The latest stretch of at least a minute that no session covers, between dayStart and end,
 * trimmed to its last maxLen. Null when the whole range is covered.
 */
export function latestOpenStretch(
  sessions: WorkSession[],
  dayStart: number,
  end: number,
  now: number,
  maxLen: number,
): { start: number; end: number } | null {
  const blocks = sessions
    .map((s) => ({ start: s.start, end: s.end ?? Math.max(now, s.start) }))
    .filter((b) => b.end > dayStart && b.start < end)
    .sort((a, b) => b.end - a.end);
  let gapEnd = end;
  for (const b of blocks) {
    if (gapEnd - b.end >= 60_000) return { start: Math.max(b.end, gapEnd - maxLen), end: gapEnd };
    gapEnd = Math.min(gapEnd, b.start);
  }
  return gapEnd - dayStart >= 60_000 ? { start: Math.max(dayStart, gapEnd - maxLen), end: gapEnd } : null;
}
