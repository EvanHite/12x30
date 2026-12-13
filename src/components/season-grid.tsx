"use client";

import { useMemo } from "react";
import { challengeGridDays } from "@/lib/calendar";
import { goalMs, type Rules } from "@/lib/config";
import { fmtDay, fmtDayLong, fmtHM } from "@/lib/format";
import { challengeDayNumber, lastDay, type Person, type Summary } from "@/lib/stats";
import { daysBetween, parseDayKey, type DayKey } from "@/lib/time";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const RESULTS = {
  hit: { emoji: "🔥", label: "goal met" },
  frozen: { emoji: "❄️", label: "streak frozen" },
  miss: { emoji: "💀", label: "goal missed" },
  live: null,
  none: null,
};

export function SeasonGrid({
  people,
  rules,
  summaries,
  todayKey,
  focus,
  onPick,
}: {
  people: Person[];
  rules: Rules;
  summaries: Map<string, Summary>;
  todayKey: DayKey;
  focus: DayKey;
  onPick: (d: DayKey) => void;
}) {
  const goal = goalMs(rules);
  const days = useMemo(() => challengeGridDays(rules), [rules]);

  return (
    <section className="card season wide" aria-labelledby="sg-title">
      <div className="card-head">
        <h2 className="h2" id="sg-title">
          {rules.days} {rules.days === 1 ? "day" : "days"}
        </h2>
        <span className="sub">
          {fmtDay(rules.start)} to {fmtDay(lastDay(rules))}
        </span>
      </div>
      <div className="sg-wd" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="sg">
        {days.map((d) => {
          const n = challengeDayNumber(d, rules);
          const { day, month } = parseDayKey(d);
          if (n === null) {
            return (
              <div key={d} className="sd out" aria-hidden="true">
                <span className="sd-top">
                  <span className="sd-n">{day}</span>
                </span>
              </div>
            );
          }
          const isToday = d === todayKey;
          const future = daysBetween(todayKey, d) > 0;
          const values = people.map((p) => {
            const summary = summaries.get(p.id)!;
            const hidden = future || (p.leftAt !== null && d > summary.todayKey);
            const v = hidden ? 0 : (summary.totals.get(d) ?? 0);
            const state = hidden ? "none" : v >= goal ? "hit" : summary.frozen.has(d) ? "frozen"
              : isToday || d === summary.todayKey ? "live" : "miss";
            return { p, v, state, result: RESULTS[state], time: hidden ? "" : fmtHM(v) };
          });
          const details = values.map(({ p, time, result }) => `${p.name} ${time}${result ? `, ${result.label}` : ""}`);
          const label = `Day ${n}, ${fmtDayLong(d)}${future ? "" : `: ${details.join(", ")}`}`;
          return (
            <button
              key={d}
              type="button"
              className={`sd${isToday ? " today" : ""}${future ? " future" : ""}${d === focus && !isToday ? " focus" : ""}`}
              onClick={() => onPick(d)}
              aria-label={label}
              title={label}
            >
              <span className="sd-top">
                <span className="sd-n">
                  {(n === 1 || day === 1) && <small>{MONTHS[month - 1]}</small>}
                  {day}
                </span>
                <span className="sd-day">{isToday ? "Today" : `Day ${n}`}</span>
              </span>
              <span className="sd-lanes">
                {values.map(({ p, v, state, time, result }) => (
                  <span key={p.id} className={`sl p${p.color} ${state}`}>
                    <span className="sl-bar">
                      <i style={{ width: `${Math.min(1, v / goal) * 100}%` }} />
                    </span>
                    <span className="sl-v">{time}</span>
                    {result && <span className="sl-result" aria-hidden="true">{result.emoji}</span>}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
