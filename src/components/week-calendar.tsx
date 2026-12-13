"use client";

import { useEffect, useMemo, useState, type CSSProperties, type Ref } from "react";
import { AXIS, dayFraction, lanesFor, weekOf, type Block, type DayLane } from "@/lib/calendar";
import { GOAL_MS } from "@/lib/config";
import { fmtClock, fmtClockMini, fmtDay, fmtDayLong, fmtDuration, fmtHM, weekdayShort } from "@/lib/format";
import { slotOf } from "@/lib/people";
import { challengeDayNumber, FIRST_DAY, LAST_DAY, type Person, type WorkSession } from "@/lib/stats";
import { addDays, daysBetween, mondayOf, parseDayKey, type DayKey } from "@/lib/time";
import { ChevronIcon } from "./icons";

const NARROW = "(max-width: 959px)";

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW).matches);
  useEffect(() => {
    const m = window.matchMedia(NARROW);
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

const pct = (f: number) => `${(f * 100).toFixed(4)}%`;
const minDay = (a: DayKey, b: DayKey) => (daysBetween(a, b) < 0 ? b : a);
const maxDay = (a: DayKey, b: DayKey) => (daysBetween(a, b) > 0 ? b : a);
type Lanes = Map<string, Map<DayKey, DayLane>>;

function weekTitle(monday: DayKey): string {
  const sunday = addDays(monday, 6);
  const a = parseDayKey(monday);
  const b = parseDayKey(sunday);
  return a.month === b.month ? `${fmtDay(monday)} to ${b.day}` : `${fmtDay(monday)} to ${fmtDay(sunday)}`;
}

function weekSub(monday: DayKey, todayKey: DayKey): string {
  const off = daysBetween(mondayOf(todayKey), monday) / 7;
  if (off === 0) return "This week";
  if (off === -1) return "Last week";
  if (off === 1) return "Next week";
  return `Week ${daysBetween(mondayOf(FIRST_DAY), monday) / 7 + 1}`;
}

export function WeekCalendar({
  people,
  sessions,
  now,
  todayKey,
  focus,
  setFocus,
  onOpen,
  sectionRef,
}: {
  people: Person[];
  sessions: WorkSession[];
  now: number;
  todayKey: DayKey;
  focus: DayKey;
  setFocus: (d: DayKey) => void;
  onOpen: (s: WorkSession) => void;
  sectionRef?: Ref<HTMLElement>;
}) {
  const narrow = useNarrow();
  const monday = mondayOf(focus);
  const days = narrow ? [focus] : weekOf(monday);
  const lo = minDay(FIRST_DAY, todayKey);
  const hi = maxDay(LAST_DAY, todayKey);
  const lanes = useMemo<Lanes>(() => new Map(people.map((p) => [p.id, lanesFor(p.id, sessions, now)])), [people, sessions, now]);

  const showsToday = days.includes(todayKey);
  const nowAt = dayFraction(todayKey, now);
  const nowMin = nowAt === null ? null : nowAt * 24 * 60;

  const step = (dir: -1 | 1) => {
    const next = addDays(focus, dir * (narrow ? 1 : 7));
    setFocus(daysBetween(next, lo) > 0 ? lo : daysBetween(hi, next) > 0 ? hi : next);
  };
  const canPrev = narrow ? daysBetween(lo, focus) > 0 : daysBetween(mondayOf(lo), monday) > 0;
  const canNext = narrow ? daysBetween(focus, hi) > 0 : daysBetween(monday, mondayOf(hi)) > 0;
  const dayNum = challengeDayNumber(focus);

  return (
    <section className="card week wide" aria-labelledby="wk-title" ref={sectionRef}>
      <div className="card-head">
        <h2 className="h2" id="wk-title">
          {narrow ? fmtDayLong(focus) : weekTitle(monday)}
        </h2>
        <span className="sub">{narrow ? (focus === todayKey ? "Today" : dayNum ? `Day ${dayNum}` : "") : weekSub(monday, todayKey)}</span>
        <div className="tools">
          {narrow && focus !== todayKey && (
            <button type="button" className="btn-s" onClick={() => setFocus(todayKey)}>
              Today
            </button>
          )}
          {!narrow && (
            <div className="nav">
              <button type="button" className="iconbtn" onClick={() => step(-1)} disabled={!canPrev} aria-label="Previous week">
                <ChevronIcon dir="left" />
              </button>
              <button type="button" className="btn-s" onClick={() => setFocus(todayKey)} aria-current={showsToday ? "true" : undefined}>
                Today
              </button>
              <button type="button" className="iconbtn" onClick={() => step(1)} disabled={!canNext} aria-label="Next week">
                <ChevronIcon dir="right" />
              </button>
            </div>
          )}
        </div>
      </div>

      {narrow && (
        <div className="pager">
          <button type="button" className="iconbtn" onClick={() => step(-1)} disabled={!canPrev} aria-label="Previous day">
            <ChevronIcon dir="left" />
          </button>
          <div className="strip">
            {weekOf(monday).map((d) => {
              const n = challengeDayNumber(d);
              const future = daysBetween(todayKey, d) > 0;
              const outOfRange = daysBetween(d, lo) > 0 || daysBetween(hi, d) > 0;
              return (
                <button
                  key={d}
                  type="button"
                  className={`${future ? "future" : ""}${n === null ? " out" : ""}`}
                  aria-current={d === focus ? "true" : undefined}
                  disabled={outOfRange}
                  onClick={() => setFocus(d)}
                  aria-label={fmtDayLong(d)}
                >
                  {weekdayShort(d).charAt(0)}
                  <b>{parseDayKey(d).day}</b>
                  <span className="marks">
                    {n !== null &&
                      !future &&
                      people.map((p) => {
                        const v = lanes.get(p.id)?.get(d)?.total ?? 0;
                        return <i key={p.id} className={`p${slotOf(p.id)}${v >= GOAL_MS ? "" : " miss"}`} />;
                      })}
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="iconbtn" onClick={() => step(1)} disabled={!canNext} aria-label="Next day">
            <ChevronIcon dir="right" />
          </button>
        </div>
      )}

      <div className="cal" style={{ "--cols": days.length } as CSSProperties}>
        <div className="cal-head">
          <div />
          {days.map((d) => (
            <DayHead key={d} day={d} todayKey={todayKey} people={people} lanes={lanes} named={narrow} />
          ))}
        </div>
        <div className="cal-body">
          <div className="axis" aria-hidden="true">
            {AXIS.map((a) => (
              <span
                key={a.minutes}
                className={`${a.midnight ? "mid" : ""}${showsToday && nowMin !== null && Math.abs(a.minutes - nowMin) < 34 ? " hide" : ""}`}
                style={{ top: pct(a.at) }}
              >
                {a.label}
              </span>
            ))}
            {showsToday && nowAt !== null && (
              <span className="nowtag" style={{ top: pct(nowAt) }}>
                {fmtClockMini(now)}
              </span>
            )}
          </div>
          {days.map((d) => (
            <div key={d} className={`col${d === todayKey ? " today" : ""}${challengeDayNumber(d) === null ? " out" : ""}`}>
              {people.map((p) => (
                <div key={p.id} className={`lane p${slotOf(p.id)}`}>
                  {lanes
                    .get(p.id)
                    ?.get(d)
                    ?.blocks.map((b) => <BlockView key={b.key} block={b} owner={p} onOpen={onOpen} />)}
                </div>
              ))}
              {d === todayKey && nowAt !== null && <div className="nowline" style={{ top: pct(nowAt) }} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DayHead({
  day,
  todayKey,
  people,
  lanes,
  named,
}: {
  day: DayKey;
  todayKey: DayKey;
  people: Person[];
  lanes: Lanes;
  named: boolean;
}) {
  const n = challengeDayNumber(day);
  const isToday = day === todayKey;
  const future = daysBetween(todayKey, day) > 0;
  return (
    <div className={`dh${isToday ? " today" : ""}${future ? " future" : ""}${n === null ? " out" : ""}`}>
      {!named && (
        <div className="dh-top">
          <span className="dh-wd">{weekdayShort(day)}</span>
          <span className="dh-n">{parseDayKey(day).day}</span>
          <span className="dh-day">{isToday ? "Today" : n !== null ? `Day ${n}` : ""}</span>
        </div>
      )}
      <div className="dh-tot">
        {people.map((p) => {
          const v = lanes.get(p.id)?.get(day)?.total ?? 0;
          if (future || (n === null && v === 0)) return <span key={p.id} />;
          const state = v >= GOAL_MS ? " hit" : isToday ? " live" : n === null ? "" : " miss";
          return (
            <span key={p.id} className={`dt p${slotOf(p.id)}${state}`} title={`${p.name}: ${fmtDuration(v)}`}>
              {named && <span className="nm">{p.name}</span>}
              {fmtHM(v)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

const MIN = 60_000;

function BlockView({ block, owner, onOpen }: { block: Block; owner: Person; onOpen: (s: WorkSession) => void }) {
  const s = block.session;
  const len = (block.end - block.start) / MIN;
  const size = len >= 90 ? "l2" : len >= 45 ? "l1" : "l0";
  const until = s.end === null ? "now" : fmtClock(s.end);
  const label = `${owner.name}, ${fmtClock(s.start)} to ${until}, ${fmtDuration((s.end ?? block.end) - s.start)}${s.source === "manual" ? ", added by hand" : ""}${s.note ? `. ${s.note}` : ""}`;
  const cls = `blk ${size}${block.running ? " live" : ""}${block.continued ? " cont" : ""}${s.source === "manual" ? " manual" : ""}`;
  return (
    <button
      type="button"
      className={cls}
      style={{ top: pct(block.top), height: pct(block.height) }}
      onClick={() => onOpen(s)}
      aria-label={label}
      title={label}
    >
      {!block.continued && <span className="bt">{fmtClockMini(block.start)}</span>}
      {!block.running && !block.carries && <span className="bb">{fmtClockMini(block.end)}</span>}
    </button>
  );
}
