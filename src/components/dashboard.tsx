"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { goalMs, type Rules } from "@/lib/config";
import { fmtDuration, fmtTimer } from "@/lib/format";
import { Lobby, Setup } from "./setup";
import { Modal } from "./modal";
import { dayKeyOf, phaseAt, lastDay, endOfDay, summarize, type Summary, type WorkSession } from "@/lib/stats";
import type { StatePayload } from "@/lib/types";
import type { DayKey } from "@/lib/time";
import { playCheer, primeAudio } from "./cheer-sound";
import { confetti } from "./confetti";
import { ChallengeCard } from "./challenge-card";
import { ClockCard } from "./clock-card";
import { NoteDialog } from "./note-dialog";
import { PasswordDialog } from "./password-dialog";
import { SeasonGrid } from "./season-grid";
import { SessionDialog, type SessionDialogMode } from "./session-dialog";
import { Topbar, Wordmark } from "./topbar";
import { useAppState, useNow } from "./use-app-state";
import { WeekCalendar } from "./week-calendar";

export function Dashboard() {
  const app = useAppState();
  const { notice, clearNotice, say } = app;

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(clearNotice, 3600);
    return () => window.clearTimeout(t);
  }, [notice, clearNotice]);

  return (
    <>
      {app.state ? (
        <Workspace key={app.state.me} state={app.state} now={app.now} write={app.write} say={say} />
      ) : (
        <Skeleton failed={app.loadFailed} />
      )}
      <div className="toast-slot" aria-live="polite">
        {notice && (
          <div className="toast" role="status" key={notice.id}>
            {notice.text}
          </div>
        )}
      </div>
    </>
  );
}

const TITLE = "12×30";

/**
 * While you're clocked in, the tab title ticks with your time today (the big timer), so it
 * shows from any other tab. Chrome slows a background tab's own timers to once a minute,
 * but not a worker's, so a tiny worker drives the tick.
 */
function useTabTimer(working: boolean, today: number, at: number, clock: () => number) {
  const base = useRef({ today, at });
  useEffect(() => {
    base.current = { today, at };
  }, [today, at]);

  useEffect(() => {
    if (!working) {
      document.title = TITLE;
      return;
    }
    const show = () => {
      const b = base.current;
      const title = `${fmtTimer(b.today + Math.max(0, clock() - b.at))} · ${TITLE}`;
      if (document.title !== title) document.title = title;
    };
    show();
    let worker: Worker | null = null;
    let url = "";
    let timer = 0;
    try {
      url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 250)"], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = show;
    } catch {
      timer = window.setInterval(show, 250);
    }
    return () => {
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      window.clearInterval(timer);
      document.title = TITLE;
    };
  }, [working, clock]);
}

function Skeleton({ failed }: { failed: null | "offline" | "server" }) {
  return (
    <div aria-busy={!failed}>
      <header className="shell top">
        <Wordmark as="h1" />
        {failed && (
          <span className="dayline" role="status">
            {failed === "server" ? "Server error. Retrying." : "Can't reach the server. Retrying."}
          </span>
        )}
      </header>
      <main className="shell main">
        <div className="card skel" />
        <div className="card skel" />
        <div className="card skel-wide wide" />
      </main>
    </div>
  );
}

type Write = ReturnType<typeof useAppState>["write"];

interface Props {
  state: StatePayload;
  now: () => number;
  write: Write;
  say: (msg: string) => void;
}

function Workspace(props: Props) {
  const { state, write, say } = props;
  const now = useNow(props.now, 1000);
  const [token, setToken] = useState(() => {
    const value = new URLSearchParams(window.location.search).get("invite");
    return value && value !== state.challenge?.invite ? value : null;
  });
  const [create, setCreate] = useState(false);
  const [dialog, setDialog] = useState<"password" | { leaveId: string; start: string | null } | null>(null);
  const stayButton = useRef<HTMLButtonElement>(null);
  const [leaving, setLeaving] = useState(false);
  const group = state.challenge;
  const rules = useMemo(() => group?.start ? { ...group, start: group.start } : null, [group]);
  const finished = rules && phaseAt(now, rules) === "after";
  const me = state.users.find(p => p.id === state.me) ??
    { id: state.me, name: state.name, color: 1, leftAt: null };
  const dismiss = () => {
    window.history.replaceState(window.history.state, "", "/");
    setToken(null);
    setCreate(false);
  };
  const active = group && !finished;
  const cancelLobby = !rules && group?.creator === state.me;
  // Invalidate the prompt if another tab switches or starts the challenge.
  const requestLeave = active ? () => setDialog({ leaveId: group.id, start: group.start }) : undefined;
  const confirmingLeave = dialog && dialog !== "password" && dialog.leaveId === group?.id && dialog.start === group.start;
  const leaveWarning = cancelLobby ? "This will cancel the challenge for everyone and close the invite link."
    : rules ? "You can’t rejoin once you leave. Your timer will stop, and your group will still see your results."
    : "You can rejoin with the invite link before the challenge starts.";
  return (
    <>
      <Topbar me={me} rules={rules} now={now} todayKey={dayKeyOf(now)}
        onPassword={() => setDialog("password")} onLeave={requestLeave} />
      {!group || (finished && create) || (token && token !== group.invite) ? (
        <Setup key={token ?? "create"} token={token} write={write} onJoined={dismiss}
          onLeave={requestLeave}
          cancel={token || finished ? dismiss : undefined} />
      ) : !rules ? (
        <Lobby key={group.id} group={group} state={state} write={write} />
      ) : (
        <Loaded key={group.id} {...props} rules={rules} time={now} onNew={() => setCreate(true)} />
      )}
      {dialog === "password" && <PasswordDialog onClose={() => setDialog(null)} onDone={() => say("Password changed")} />}
      {active && confirmingLeave && (
        <Modal title={cancelLobby ? "Cancel this challenge?" : "Leave challenge?"}
          description={leaveWarning} initialFocus={stayButton}
          onClose={leaving ? undefined : () => setDialog(null)}>
          <div className="dlg-actions">
            <button type="button" ref={stayButton} className="btn-q" disabled={leaving} onClick={() => setDialog(null)}>Stay</button>
            <button type="button" className="btn-x armed" disabled={leaving} onClick={async () => {
              setLeaving(true);
              const error = await write("/api/challenges/leave", "POST", { id: group.id });
              setLeaving(false);
              if (!error) setDialog(null);
            }}>
              {leaving ? (cancelLobby ? "Canceling…" : "Leaving…") : (cancelLobby ? "Cancel challenge" : "Leave challenge")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Loaded({ state, now: clock, write, say, rules, time: now, onNew }: Props & {
  rules: Rules; time: number; onNew: () => void;
}) {
  const goal = goalMs(rules);
  const people = state.users;
  const me = people.find((p) => p.id === state.me)!;
  const [compare, setCompare] = useState("");
  const partner = people.find(p => p.id === compare) ?? people.find(p => p.id !== me.id);
  const visible = people.length > 2 && partner ? [me, partner] : people;
  const phase = phaseAt(now, rules);
  const finished = phase === "after";
  const cutoff = endOfDay(lastDay(rules));
  const todayKey = dayKeyOf(now);
  const defaultDay = finished ? lastDay(rules) : todayKey;
  const sessions = useMemo(() => finished ? state.sessions.map(s =>
    s.end === null ? { ...s, end: Math.max(s.start, cutoff) } : s) : state.sessions,
    [state.sessions, finished, cutoff]);

  const summaries = useMemo(() => {
    const m = new Map<string, Summary>();
    for (const p of people) m.set(p.id, summarize(sessions, p.id, Math.min(p.leftAt ?? now, cutoff), rules));
    return m;
  }, [people, sessions, now, rules, cutoff]);
  const mine = summaries.get(me.id)!;
  const theirs = partner ? summaries.get(partner.id)! : null;

  const [focus, setFocus] = useState<DayKey>(defaultDay);
  const [dialog, setDialog] = useState<SessionDialogMode | { kind: "note"; session: WorkSession & { end: number } } | null>(null);
  const [busy, setBusy] = useState(false);
  const calRef = useRef<HTMLElement>(null);

  // Follow the day rollover if the page stays open overnight.
  const lastToday = useRef(defaultDay);
  useEffect(() => {
    if (lastToday.current !== defaultDay) {
      const was = lastToday.current;
      setFocus((f) => (f === was ? defaultDay : f));
      lastToday.current = defaultDay;
    }
  }, [defaultDay]);

  useEffect(() => primeAudio(), []);

  // Confetti and a chime the first time you see that you crossed the goal each day. If the tab is in
  // the background when it happens, it waits until you come back to it.
  const hit = phase === "during" && mine.today >= goal;
  useEffect(() => {
    if (!hit) return;
    const key = `x30-cheer-${me.id}-${todayKey}`;
    if (localStorage.getItem(key)) return;
    const cheer = () => {
      if (document.visibilityState !== "visible" || localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      document.removeEventListener("visibilitychange", cheer);
      const css = getComputedStyle(document.documentElement);
      confetti(["--p1", "--p2", "--ink"].map((v) => css.getPropertyValue(v).trim() || "#888"));
      playCheer();
    };
    cheer();
    document.addEventListener("visibilitychange", cheer);
    return () => document.removeEventListener("visibilitychange", cheer);
  }, [hit, me.id, todayKey]);

  // A note when your partner crosses the goal while you're looking.
  const partnerHit = (theirs?.today ?? 0) >= goal;
  const partnerWasHit = useRef<string | null>(null);
  useEffect(() => {
    if (partner && !partner.leftAt && !finished) {
      const key = `${partner.id}/${todayKey}`;
      if (partnerWasHit.current === key && partnerHit) say(`${partner.name} hit ${fmtDuration(goal)}`);
      partnerWasHit.current = partnerHit ? null : key;
    }
  }, [partnerHit, partner, todayKey, goal, finished, say]);

  const working = mine.active !== null;
  useTabTimer(working, mine.today, now, clock);
  const active = mine.active;
  const clockToggle = useCallback(async () => {
    setBusy(true);
    const t = clock();
    const err = await write("/api/clock", "POST", { action: active ? "out" : "in" }, (s) => ({
      ...s,
      sessions: active
        ? s.sessions.map((x) => (x.userId === me.id && x.end === null ? { ...x, end: Math.max(t, x.start) } : x))
        : [...s.sessions, { id: -1, userId: me.id, start: t, end: null, source: "clock", edited: false, note: null }],
    }));
    setBusy(false);
    // Clocked out: ask what got done. The clock already stopped, so skipping loses nothing.
    if (!err && active && active.id > 0) setDialog({ kind: "note", session: { ...active, end: Math.max(t, active.start) } });
  }, [active, clock, me.id, write]);

  const openSession = useCallback(
    (s: WorkSession) => {
      if (s.id < 0) return;
      if (!finished && s.userId === me.id) setDialog({ kind: "edit", session: s });
      else {
        const owner = people.find((p) => p.id === s.userId);
        if (owner) setDialog({ kind: "view", session: s, owner });
      }
    },
    [me.id, people, finished],
  );

  const pickDay = useCallback((d: DayKey) => {
    setFocus(d);
    calRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, []);

  const sessionDialog = dialog && dialog.kind !== "note" ? dialog : null;
  const noteDialog = dialog && dialog.kind === "note" ? dialog : null;

  return (
    <>
      <main className="shell main">
        {phase === "during" ? <ClockCard
          me={me}
          goal={goal}
          people={people}
          summaries={summaries}
          sessions={state.sessions}
          todayKey={todayKey}
          busy={busy}
          onClock={clockToggle}
        /> : <section className="card clock">
          <h2>{finished ? "Challenge complete" : "Starts soon"}</h2>
          {finished && <button className="btn-p" onClick={onNew}>Create a challenge</button>}
        </section>}
        <ChallengeCard people={people} summaries={summaries} phase={phase} rules={rules} />
        {people.length > 2 && <label className="compare wide">Compare with
          <select value={partner?.id} onChange={e => setCompare(e.target.value)}>
            {people.filter(p => p.id !== me.id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>}
        <WeekCalendar
          people={visible}
          sessions={sessions}
          summaries={summaries}
          rules={rules}
          now={Math.min(now, cutoff)}
          todayKey={todayKey}
          focus={focus}
          setFocus={setFocus}
          onOpen={openSession}
          sectionRef={calRef}
        />
        <SeasonGrid people={visible} summaries={summaries} rules={rules} todayKey={todayKey} focus={focus} onPick={pickDay} />
      </main>

      {sessionDialog && (
        <SessionDialog
          mode={sessionDialog}
          now={now}
          onClose={() => setDialog(null)}
          onSave={(change) =>
            sessionDialog.kind === "edit"
              ? write(`/api/sessions/${sessionDialog.session.id}`, "PATCH", change, undefined, true)
              : write("/api/sessions", "POST", change, undefined, true)
          }
          onDelete={(s) => write(`/api/sessions/${s.id}`, "DELETE", undefined, undefined, true)}
        />
      )}
      {noteDialog && (
        <NoteDialog
          session={noteDialog.session}
          onClose={() => setDialog(null)}
          onSave={(note) => write(`/api/sessions/${noteDialog.session.id}`, "PATCH", { note }, undefined, true)}
        />
      )}
    </>
  );
}
