"use client";

import { useState, type ReactNode } from "react";
import { fmtClock, fmtDuration, fmtHM, fmtTimer } from "@/lib/format";
import { dayKeyOf, endOfDay, type Person, type Summary, type WorkSession } from "@/lib/stats";
import type { DayKey } from "@/lib/time";

function lastOutOf(sessions: WorkSession[], userId: string): number | null {
  let last: number | null = null;
  for (const s of sessions) if (s.userId === userId && s.end !== null && (last === null || s.end > last)) last = s.end;
  return last;
}

/** When the goal lands today if the running session keeps going, or null if it can't land before the day ends. */
function projection(s: Summary): number | null {
  if (s.projectedGoalAt === null) return null;
  return s.projectedGoalAt <= endOfDay(s.todayKey) ? s.projectedGoalAt : null;
}

function rowNote(s: Summary, goal: number): ReactNode {
  const label = fmtDuration(goal);
  if (s.active) {
    if (s.goalHitAt !== null) return <><b>Working</b>, {label} done</>;
    const at = projection(s);
    return <><b>Working</b>{at !== null ? `, ${label} at ${fmtClock(at)}` : ""}</>;
  }
  if (s.goalHitAt !== null) return <b>{label} done</b>;
  if (s.today > 0) return `${fmtHM(goal - s.today)} to go`;
  return "Not in yet";
}

function Timer({ ms, running }: { ms: number; running: boolean }) {
  const [h, m, s] = fmtTimer(ms).split(":");
  return (
    <div className={`timer${running ? "" : " stopped"}`} role="timer" aria-label={`Worked today: ${fmtDuration(ms)}`}>
      {h}:{m}:<span className="sec">{s}</span>
    </div>
  );
}

export function ClockCard({
  me,
  goal,
  people,
  summaries,
  sessions,
  todayKey,
  busy,
  onClock,
}: {
  me: Person;
  goal: number;
  people: Person[];
  summaries: Map<string, Summary>;
  sessions: WorkSession[];
  todayKey: DayKey;
  busy: boolean;
  onClock: () => void;
}) {
  const mine = summaries.get(me.id)!;
  const working = mine.active !== null;
  const lastOut = lastOutOf(sessions, me.id);
  const outToday = lastOut !== null && dayKeyOf(lastOut) === todayKey;
  const [stamp, setStamp] = useState(false);

  let status: ReactNode;
  if (working) status = <>Working since <b className="on">{fmtClock(mine.active!.start)}</b></>;
  else if (outToday) status = <>Clocked out at <b>{fmtClock(lastOut!)}</b></>;
  else status = "Off the clock";

  return (
    <section className={`card clock p${me.color}`} aria-label="Your clock">
      <p className="status">{status}</p>
      <div className="clockrow">
        <Timer ms={mine.today} running={working} />
        <button
          type="button"
          className={`punch${working ? "" : " in"}${stamp ? " stamp" : ""}`}
          onClick={() => {
            if (busy) return;
            setStamp(true);
            onClock();
          }}
          onAnimationEnd={() => setStamp(false)}
          aria-disabled={busy || undefined}
        >
          <span className="glyph" aria-hidden="true" />
          {working ? "Clock out" : "Clock in"}
        </button>
      </div>
      <div className="race" role="group" aria-label="Today">
        <p className="race-k">Today</p>
        {people.map((p) => {
          const s = summaries.get(p.id);
          if (!s) return null;
          return (
            <div key={p.id} className={`tr p${p.color}`}>
              <div className="tr-top">
                <span className="tr-name">{p.name}</span>
                <span className="tr-val">{fmtHM(s.today)}</span>
                <span className="tr-note">{p.leftAt ? "Left challenge" : rowNote(s, goal)}</span>
              </div>
              <div className="bar" aria-hidden="true">
                <i style={{ width: `${Math.min(1, s.today / goal) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
