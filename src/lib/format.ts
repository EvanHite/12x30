import { CHALLENGE } from "./config";
import { parseDayKey, zonedTimeToMs, type DayKey } from "./time";

const TZ = CHALLENGE.timeZone;

const clockFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

/** 8:12 AM */
export function fmtClock(ms: number): string {
  return clockFmt.format(new Date(ms));
}

/** 8:12a, 12p */
export function fmtClockShort(ms: number): string {
  const parts = clockFmt.formatToParts(new Date(ms));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase().charAt(0);
  return minute === "00" ? `${hour}${period}` : `${hour}:${minute}${period}`;
}

/** 8:00a, 12:30p: always with minutes, for calendar blocks */
export function fmtClockMini(ms: number): string {
  const parts = clockFmt.formatToParts(new Date(ms));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase().charAt(0);
  return `${hour}:${minute}${period}`;
}

/** Hours and zero-padded minutes, for big numbers with small unit letters. */
export function hm(ms: number): { h: number; m: string } {
  const totalMin = Math.floor(Math.max(0, ms) / 60_000);
  return { h: Math.floor(totalMin / 60), m: String(totalMin % 60).padStart(2, "0") };
}

/** 7h 05m */
export function fmtHM(ms: number): string {
  const { h, m } = hm(ms);
  return `${h}h ${m}m`;
}

/** 7h 41m, 41m, 12h */
export function fmtDuration(ms: number): string {
  const totalMin = Math.floor(Math.max(0, ms) / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** 7:41:09 */
export function fmtTimer(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 131.3 (hours, one decimal, floored so 11.96 never shows as 12.0) */
export function fmtHours(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 360_000);
  return (tenths / 10).toFixed(1);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function weekdayShort(key: DayKey): string {
  const { year, month, day } = parseDayKey(key);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

/** Dec 20 */
export function fmtDay(key: DayKey): string {
  const { month, day } = parseDayKey(key);
  return `${MONTHS[month - 1]} ${day}`;
}

/** Sun, Dec 20 */
export function fmtDayLong(key: DayKey): string {
  return `${weekdayShort(key)}, ${fmtDay(key)}`;
}

/** Value for <input type="datetime-local"> in the challenge zone. */
export function toLocalInput(ms: number): string {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const hour = p.hour === "24" ? "00" : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`;
}

/** Parse a datetime-local value as challenge-zone wall time. */
export function fromLocalInput(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return zonedTimeToMs(y, mo, d, h, mi, TZ);
}
