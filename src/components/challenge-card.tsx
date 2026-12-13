"use client";

import { FlameIcon } from "./icons";
import { goalMs, type Rules } from "@/lib/config";
import { fmtDuration, fmtHM } from "@/lib/format";
import type { Person, Phase, Summary } from "@/lib/stats";

export function ChallengeCard({ people, summaries, phase, rules }: { rules: Rules; people: Person[]; summaries: Map<string, Summary>; phase: Phase }) {
  const goal = goalMs(rules);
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
        <span className="sub">{fmtDuration(goal * rules.days)} goal</span>
      </div>
      <div className="board">
        <span className="k">Total</span>
        <span className="k">Days hit</span>
        <span className="k">Streak</span>
        {people.map((p) => {
          const s = summaries.get(p.id);
          if (!s) return null;
          const counted = s.daysDone + (phase === "during" && s.today >= goal ? 1 : 0);
          return (
            <div key={p.id} className={`brow p${p.color}`}>
              <div className="bname">
                <b>{p.name}{p.leftAt ? " (left)" : ""}</b>
                <span className="btotal">{fmtHM(s.total)}</span>
                <div className="btrack" aria-hidden="true">
                  <i style={{ width: `${Math.min(1, s.total / (goal * rules.days)) * 100}%` }} />
                </div>
              </div>
              <span className="bnum" aria-label={counted > 0 ? `${s.daysHit} of ${counted} days` : `${s.daysHit} days`}>
                {s.daysHit}
                {counted > 0 && <small>/{counted}</small>}
              </span>
              <div className="streak-cell">
                <span className={`bnum streak${s.streak > 0 ? " lit" : ""}`} aria-label={`${s.streak} day streak`}>
                  <FlameIcon />
                  {s.streak}
                </span>
                {rules.freezes > 0 && (
                  <span className="freezes" aria-label={`${s.freezesLeft} of ${rules.freezes} freezes left`}
                    title="A freeze protects your streak on a missed day">
                    <span aria-hidden="true">❄️</span> {s.freezesLeft}/{rules.freezes}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {started && people.length === 2 && a && b && !a.leftAt && !b.leftAt && (
        <p className={`lead${leader ? ` p${leader.color}` : ""}`}>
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
