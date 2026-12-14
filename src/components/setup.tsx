"use client";

import { useEffect, useState } from "react";
import { DEFAULTS, goalMs, MAX_DAYS, type Goals } from "@/lib/config";
import { fmtDuration } from "@/lib/format";
import { COLORS } from "@/lib/people";
import type { Challenge, Invite, StatePayload } from "@/lib/types";
import { CheckIcon } from "./icons";
import type { useAppState } from "./use-app-state";

type Write = ReturnType<typeof useAppState>["write"];

function Summary({ goals }: { goals: Goals }) {
  return (
    <p className="login-sub">
      {fmtDuration(goalMs(goals))} a day for {goals.days} {goals.days === 1 ? "day" : "days"} · {goals.freezes} {goals.freezes === 1 ? "freeze" : "freezes"} each
    </p>
  );
}

export function Lobby({ state, group, write }: { state: StatePayload; group: Challenge; write: Write }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");
  const owner = group.creator === state.me;
  const host = state.users.find(p => p.id === group.creator);
  const full = state.users.length >= COLORS.length;
  async function copy() {
    const link = `${window.location.origin}/?invite=${group.invite}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setFallback(link);
    }
  }

  return (
    <main className="setup">
      <h1>{owner ? "Invite friends" : `${host?.name}’s challenge`}</h1>
      <Summary goals={group} />
      <div className="roster">
        {state.users.map(p => (
          <div className={`member p${p.color}`} key={p.id}>
            <span className="av">{p.name[0].toUpperCase()}</span>{p.name}
            {p.id === state.me && <small>You</small>}
          </div>
        ))}
      </div>
      {full ? <p className="hint">All six spots are filled.</p> :
        <button className="copy-link" onClick={copy}>{copied ? "Link copied" : "Copy invite link"}</button>}
      {fallback && !full && <input className="input" aria-label="Invite link" readOnly value={fallback} onFocus={e => e.target.select()} />}
      {owner && <button className="go" disabled={busy} onClick={async () => {
        setBusy(true);
        await write("/api/challenges/start", "POST", { id: group.id });
        setBusy(false);
      }}>Start challenge</button>}
      <p className="hint">{owner ? "Today counts as day 1. Invites close when you start." : `Waiting for ${host?.name} to start.`}</p>
    </main>
  );
}

export function Setup({ token, write, cancel, onJoined, onLeave }: {
  token: string | null; write: Write; cancel?: () => void; onJoined: () => void; onLeave?: () => void;
}) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [loadingError, setLoadingError] = useState("");
  const [color, setColor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(String(DEFAULTS.days));
  const [freezes, setFreezes] = useState(String(DEFAULTS.freezes));
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token) return;
    let current = true;
    async function check() {
      try {
        const res = await fetch("/api/invite?token=" + encodeURIComponent(token!));
        const data = await res.json();
        if (!current) return;
        if (res.ok) {
          setInvite(data);
          setLoadingError("");
        } else setLoadingError(data.error || "Invite unavailable");
      } catch {
        if (current) setLoadingError("Can't load the invite. Try again.");
      }
    }
    void check();
    const timer = window.setInterval(check, 15000);
    return () => { current = false; window.clearInterval(timer); };
  }, [token, retry]);

  const taken = invite?.taken ?? [];
  const selected = color && !taken.includes(color) ? color : COLORS.findIndex((_,i) => !taken.includes(i+1)) + 1;
  const unavailable = token && (loadingError || !invite || !selected);
  async function submit(form: HTMLFormElement) {
    if (!selected || busy || unavailable) return;
    setBusy(true);
    const data = new FormData(form);
    const err = token ? await write("/api/challenges/join", "POST", { token, color: selected })
      : await write("/api/challenges/create", "POST", {
        goalMinutes: Math.round(Number(data.get("hours")) * 60),
        days: Number(days), freezes: Number(freezes), color: selected,
      });
    if (!err) onJoined();
    if (err) setRetry(n => n+1);
    setBusy(false);
  }

  return (
    <main className="setup">
      <h1>{token ? invite ? `Join ${invite.host}’s challenge` : "Join challenge" : "Create a challenge"}</h1>
      {invite && <Summary goals={invite} />}
      {unavailable ? <p className="login-sub" role="status">
        {loadingError || (invite ? "All six spots are filled." : "Checking your invite…")}
      </p> : onLeave ? (
        <>
          <p className="login-sub">You can only be in one challenge at a time.</p>
          <button className="go leave" aria-haspopup="dialog" onClick={onLeave}>Leave current challenge</button>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
          {!token && (
            <div className="settings">
              <label>Work per day
                <span><input name="hours" type="number" min="0.25" step="0.25" max="24" required
                  defaultValue={DEFAULTS.goalMinutes / 60} /> hours</span>
              </label>
              <label>Days in a row
                <input type="number" min="1" max={MAX_DAYS} required value={days} onChange={e => {
                  setDays(e.target.value);
                  if (+e.target.value > 0 && +freezes > +e.target.value) setFreezes(e.target.value);
                }} />
              </label>
              <label>Streak freezes
                <input type="number" min="0" max={Number(days)} value={freezes} required onChange={e => setFreezes(e.target.value)} />
              </label>
            </div>
          )}
          <fieldset className="colors">
            <legend>Your color</legend>
            {COLORS.map((name, i) => (
              <label key={name} className={`swatch p${i+1}`} title={name}>
                <input className="sr" aria-label={name} type="radio" name="color" value={i+1}
                  disabled={taken.includes(i+1)} checked={selected === i+1} onChange={() => setColor(i+1)} />
                <span>{selected === i+1 && <CheckIcon />}</span>
              </label>
            ))}
          </fieldset>
          <button className={`go p${selected}`} type="submit" disabled={busy}>
            {token ? "Join challenge" : "Create challenge"}
          </button>
          <p className="hint">{token ? "Your group can see your hours and notes." : "Invite friends or start solo on the next screen."}</p>
        </form>
      )}
      {cancel && <button className="switch-auth" onClick={cancel}>Go back</button>}
    </main>
  );
}
