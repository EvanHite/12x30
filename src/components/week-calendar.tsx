"use client";

import { useEffect, useMemo, useState, type CSSProperties, type Ref } from "react";
import { AXIS, dayFraction, lanesFor, weekOf, type Block, type DayLane } from "@/lib/calendar";
import { goalMs, type Rules } from "@/lib/config";
import { fmtClock, fmtClockMini, fmtDay, fmtDayLong, fmtDuration, fmtHM, weekdayShort } from "@/lib/format";
import { challengeDayNumber, lastDay, type Summary, type Person, type WorkSession } from "@/lib/stats";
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
type Lanes = Map<string, Map<DayKey, DayLane>>;

function weekTitle(monday: DayKey): string {
  const sunday = addDays(monday, 6);
  const a = parseDayKey(monday);
  const b = parseDayKey(sunday);
  return a.month === b.month ? `${fmtDay(monday)} to ${b.day}` : `${fmtDay(monday)} to ${fmtDay(sunday)}`;
}

function weekSub(monday: DayKey, todayKey: DayKey, rules: Rules): string {
  const off = daysBetween(mondayOf(todayKey), monday) / 7;
  if (off === 0) return "This week";
  if (off === -1) return "Last week";
  if (off === 1) return "Next week";
  return `Week ${daysBetween(mondayOf(rules.start), monday) / 7 + 1}`;
}

export function WeekCalendar({
  people,
  rules,
  summaries,
  sessions,
  now,
  todayKey,
  focus,
  setFocus,
  onOpen,
  sectionRef,
}: {
  people: Person[];
  rules: Rules;
  summaries: Map<string, Summary>;
  sessions: WorkSession[];
  now: number;
  todayKey: DayKey;
  focus: DayKey;
  setFocus: (d: DayKey) => void;
  onOpen: (s: WorkSession) => void;
  sectionRef?: Ref<HTMLElement>;
}) {
  const goal = goalMs(rules);
  const narrow = useNarrow();
  const monday = mondayOf(focus);
  const days = narrow ? [focus] : weekOf(monday);
  const lo = minDay(rules.start, todayKey);
  const hi = lastDay(rules);
  const finished = todayKey > hi;
  const lanes = useMemo<Lanes>(() => new Map(people.map((p) => [p.id, lanesFor(p.id, sessions, now, goal)])), [people, sessions, now, goal]);

  const showsToday = days.includes(todayKey);
  const nowAt = dayFraction(todayKey, now);
  const nowMin = nowAt === null ? null : nowAt * 24 * 60;

  const step = (dir: -1 | 1) => {
    const next = addDays(focus, dir * (narrow ? 1 : 7));
    setFocus(daysBetween(next, lo) > 0 ? lo : daysBetween(hi, next) > 0 ? hi : next);
  };
  const canPrev = narrow ? daysBetween(lo, focus) > 0 : daysBetween(mondayOf(lo), monday) > 0;
  const canNext = narrow ? daysBetween(focus, hi) > 0 : daysBetween(monday, mondayOf(hi)) > 0;
  const dayNum = challengeDayNumber(focus, rules);

  return (
    <section className="card week wide" aria-labelledby="wk-title" ref={sectionRef}>
      <div className="card-head">
        <h2 className="h2" id="wk-title">
          {narrow ? fmtDayLong(focus) : weekTitle(monday)}
        </h2>
        <span className="sub">{narrow ? (focus === todayKey ? "Today" : dayNum ? `Day ${dayNum}` : "") : weekSub(monday, todayKey, rules)}</span>
        <div className="tools">
          {narrow && !finished && focus !== todayKey && (
            <button type="button" className="btn-s" onClick={() => setFocus(todayKey)}>
              Today
            </button>
          )}
          {!narrow && (
            <div className="nav">
              <button type="button" className="iconbtn" onClick={() => step(-1)} disabled={!canPrev} aria-label="Previous week">
                <ChevronIcon dir="left" />
              </button>
              {!finished && <button type="button" className="btn-s" onClick={() => setFocus(todayKey)} aria-current={showsToday ? "true" : undefined}>
                Today
              </button>}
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
              const n = challengeDayNumber(d, rules);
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
                        const status = summaries.get(p.id)?.frozen.has(d) ? " frozen" : v >= goal ? "" : " miss";
                        return <i key={p.id} className={`p${p.color}${status}`} />;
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

      <div className={people.length === 1 ? "cal solo" : "cal"} style={{ "--cols": days.length } as CSSProperties}>
        <div className="cal-head">
          <div />
          {days.map((d) => (
            <DayHead rules={rules} summaries={summaries} key={d} day={d} todayKey={todayKey} people={people} lanes={lanes} named={narrow} />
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
            <div key={d} className={`col${d === todayKey ? " today" : ""}${challengeDayNumber(d, rules) === null ? " out" : ""}`}>
              {people.map((p) => (
                <div key={p.id} className={`lane p${p.color}`}>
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
  rules,
  summaries,
  lanes,
  named,
}: {
  day: DayKey;
  todayKey: DayKey;
  people: Person[];
  rules: Rules;
  summaries: Map<string, Summary>;
  lanes: Lanes;
  named: boolean;
}) {
  const goal = goalMs(rules);
  const n = challengeDayNumber(day, rules);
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
          const frozen = summaries.get(p.id)?.frozen.has(day);
          const state = frozen ? " frozen" : v >= goal ? " hit" : isToday ? " live" : n === null ? "" : " miss";
          return (
            <span key={p.id} className={`dt p${p.color}${state}`} title={`${p.name}: ${fmtDuration(v)}${frozen ? ", streak frozen" : ""}`}>
              {named && <span className="nm">{p.name}</span>}
              {fmtHM(v)}{frozen && <span className="sr">, streak frozen</span>}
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
