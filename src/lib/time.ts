// Time zone math with no dependencies. Instants are epoch milliseconds.
// A "day key" is a calendar date written YYYY-MM-DD. With a day start hour of 4,
// day 2026-12-09 runs from 4:00 AM Dec 9 to 4:00 AM Dec 10 in the given zone.

export type DayKey = string;

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

export function zonedParts(ms: number, timeZone: string): ZonedParts {
  const out: ZonedParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const p of partsFormatter(timeZone).formatToParts(new Date(ms))) {
    if (p.type in out) out[p.type as keyof ZonedParts] = Number(p.value);
  }
  if (out.hour === 24) out.hour = 0;
  return out;
}

/** Local wall time minus UTC at this instant, in ms. */
export function tzOffsetMs(ms: number, timeZone: string): number {
  const p = zonedParts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - (ms - (((ms % 1000) + 1000) % 1000));
}

/** The instant the wall clock in timeZone reads the given local time. */
export function zonedTimeToMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const local = Date.UTC(year, month - 1, day, hour, minute);
  const first = tzOffsetMs(local, timeZone);
  let t = local - first;
  const second = tzOffsetMs(t, timeZone);
  if (second !== first) {
    const t2 = local - second;
    if (tzOffsetMs(t2, timeZone) === second) t = t2;
  }
  return t;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toDayKey(year: number, month: number, day: number): DayKey {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function parseDayKey(key: DayKey): { year: number; month: number; day: number } {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

function dayKeyUtcMs(key: DayKey): number {
  const { year, month, day } = parseDayKey(key);
  return Date.UTC(year, month - 1, day);
}

export function addDays(key: DayKey, n: number): DayKey {
  const d = new Date(dayKeyUtcMs(key) + n * 86_400_000);
  return toDayKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Whole days from a to b (b minus a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((dayKeyUtcMs(b) - dayKeyUtcMs(a)) / 86_400_000);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(key: DayKey): number {
  return new Date(dayKeyUtcMs(key)).getUTCDay();
}

/** Monday of the week containing key. */
export function mondayOf(key: DayKey): DayKey {
  return addDays(key, -((weekdayOf(key) + 6) % 7));
}

export function dayKeyAt(ms: number, timeZone: string, dayStartHour: number): DayKey {
  const p = zonedParts(ms, timeZone);
  const key = toDayKey(p.year, p.month, p.day);
  return p.hour < dayStartHour ? addDays(key, -1) : key;
}

const dayStartCache = new Map<string, number>();

export function dayStartMs(key: DayKey, timeZone: string, dayStartHour: number): number {
  const cacheKey = `${timeZone}|${dayStartHour}|${key}`;
  let v = dayStartCache.get(cacheKey);
  if (v === undefined) {
    const { year, month, day } = parseDayKey(key);
    v = zonedTimeToMs(year, month, day, dayStartHour, 0, timeZone);
    if (dayStartCache.size > 5000) dayStartCache.clear();
    dayStartCache.set(cacheKey, v);
  }
  return v;
}

export function dayEndMs(key: DayKey, timeZone: string, dayStartHour: number): number {
  return dayStartMs(addDays(key, 1), timeZone, dayStartHour);
}

export interface DaySegment {
  day: DayKey;
  start: number;
  end: number;
}

/** Cut [start, end) at day boundaries. */
export function splitByDay(
  start: number,
  end: number,
  timeZone: string,
  dayStartHour: number,
): DaySegment[] {
  const out: DaySegment[] = [];
  if (!(end > start)) return out;
  let key = dayKeyAt(start, timeZone, dayStartHour);
  let s = start;
  for (let guard = 0; s < end && guard < 1000; guard++) {
    const boundary = dayEndMs(key, timeZone, dayStartHour);
    const e = Math.min(end, boundary);
    if (e > s) out.push({ day: key, start: s, end: e });
    s = Math.max(e, s);
    key = addDays(key, 1);
  }
  return out;
}
