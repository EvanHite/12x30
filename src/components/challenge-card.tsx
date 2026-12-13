"use client";

import { FlameIcon } from "./icons";
import { GOAL_MS, TOTAL_GOAL_MS } from "@/lib/config";
import { fmtHM } from "@/lib/format";
import { slotOf } from "@/lib/people";
import type { Person, Phase, Summary } from "@/lib/stats";

export function ChallengeCard({ people, summaries, phase }: { people: Person[]; summaries: Map<string, Summary>; phase: Phase }) {
  const [a, b] = people;
  const sa = a ? summaries.get(a.id) : undefined;
  const sb = b ? summaries.get(b.id) : undefined;
  const diff = sa && sb ? sa.total - sb.total : 0;
  const leader = Math.abs(diff) < 60_000 ? null : diff > 0 ? a : b;
  const started = (sa?.total ?? 0) + (sb?.total ?? 0) > 0;

  return (
    <section className="card challenge" aria-labelledby="ch-title">
      <div className="card-head">
        <h2 className="h2" id="ch-title">
          Challenge
        </h2>
        <span className="sub">{TOTAL_GOAL_MS / 3_600_000}h goal</span>
      </div>
      <div className="board">
        <span className="k">Total</span>
        <span className="k">Days hit</span>
        <span className="k">Streak</span>
        {people.map((p) => {
          const s = summaries.get(p.id);
          if (!s) return null;
          const counted = s.daysDone + (phase === "during" && s.today >= GOAL_MS ? 1 : 0);
          return (
            <div key={p.id} className={`brow p${slotOf(p.id)}`}>
              <div className="bname">
                <b>{p.name}</b>
                <span className="btotal">{fmtHM(s.total)}</span>
                <div className="btrack" aria-hidden="true">
                  <i style={{ width: `${Math.min(1, s.total / TOTAL_GOAL_MS) * 100}%` }} />
                </div>
              </div>
              <span className="bnum" aria-label={counted > 0 ? `${s.daysHit} of ${counted} days` : `${s.daysHit} days`}>
                {s.daysHit}
                {counted > 0 && <small>/{counted}</small>}
              </span>
              <span className={`bnum streak${s.streak > 0 ? " lit" : ""}`} aria-label={`${s.streak} day streak`}>
                <FlameIcon />
                {s.streak}
              </span>
            </div>
          );
        })}
      </div>
      {started && a && b && (
        <p className={`lead${leader ? ` p${slotOf(leader.id)}` : ""}`}>
          {leader ? (
            <>
              <b>{leader.name}</b> leads by {fmtHM(Math.abs(diff))}
            </>
          ) : (
            "Dead even"
          )}
        </p>
      )}
    </section>
  );
}
