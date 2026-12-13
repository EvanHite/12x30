"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GOAL_MS } from "@/lib/config";
import { fmtTimer } from "@/lib/format";
import { slotOf } from "@/lib/people";
import { dayKeyOf, phaseAt, summarize, type Summary, type WorkSession } from "@/lib/stats";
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
        <Loaded state={app.state} now={app.now} write={app.write} say={say} />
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

function Loaded({
  state,
  now: clock,
  write,
  say,
}: {
  state: StatePayload;
  now: () => number;
  write: Write;
  say: (msg: string) => void;
}) {
  const now = useNow(clock, 1000);
  const people = useMemo(() => [...state.users].sort((a, b) => slotOf(a.id) - slotOf(b.id)), [state.users]);
  const me = people.find((p) => p.id === state.me) ?? people[0];
  const partner = people.find((p) => p.id !== me.id) ?? null;
  const todayKey = dayKeyOf(now);
  const phase = phaseAt(now);

  const summaries = useMemo(() => {
    const m = new Map<string, Summary>();
    for (const p of people) m.set(p.id, summarize(state.sessions, p.id, now));
    return m;
  }, [people, state.sessions, now]);
  const mine = summaries.get(me.id)!;
  const theirs = partner ? summaries.get(partner.id)! : null;

  const [focus, setFocus] = useState<DayKey>(todayKey);
  const [dialog, setDialog] = useState<SessionDialogMode | "password" | { kind: "note"; session: WorkSession & { end: number } } | null>(null);
  const [busy, setBusy] = useState(false);
  const calRef = useRef<HTMLElement>(null);

  // Follow the day rollover if the page stays open overnight.
  const lastToday = useRef(todayKey);
  useEffect(() => {
    if (lastToday.current !== todayKey) {
      const was = lastToday.current;
      setFocus((f) => (f === was ? todayKey : f));
      lastToday.current = todayKey;
    }
  }, [todayKey]);

  useEffect(() => primeAudio(), []);

  // Confetti and a chime the first time you see that you crossed 12h each day. If the tab is in
  // the background when it happens, it waits until you come back to it.
  const hit = mine.today >= GOAL_MS;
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

  // A note when your partner crosses 12h while you're looking.
  const partnerHit = (theirs?.today ?? 0) >= GOAL_MS;
  const partnerWasHit = useRef<boolean | null>(null);
  useEffect(() => {
    if (partnerWasHit.current === false && partnerHit && partner) say(`${partner.name} hit 12h`);
    partnerWasHit.current = partnerHit;
  }, [partnerHit, partner, say]);
  useEffect(() => {
    partnerWasHit.current = null;
  }, [todayKey]);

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
      if (s.userId === me.id) setDialog({ kind: "edit", session: s });
      else {
        const owner = people.find((p) => p.id === s.userId);
        if (owner) setDialog({ kind: "view", session: s, owner });
      }
    },
    [me.id, people],
  );

  const pickDay = useCallback((d: DayKey) => {
    setFocus(d);
    calRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, []);

  const sessionDialog = dialog && dialog !== "password" && dialog.kind !== "note" ? dialog : null;
  const noteDialog = dialog && dialog !== "password" && dialog.kind === "note" ? dialog : null;

  return (
    <>
      <Topbar me={me} phase={phase} todayKey={todayKey} onPassword={() => setDialog("password")} />
      <main className="shell main">
        <ClockCard
          me={me}
          people={people}
          summaries={summaries}
          sessions={state.sessions}
          todayKey={todayKey}
          busy={busy}
          onClock={clockToggle}
        />
        <ChallengeCard people={people} summaries={summaries} phase={phase} />
        <WeekCalendar
          people={people}
          sessions={state.sessions}
          now={now}
          todayKey={todayKey}
          focus={focus}
          setFocus={setFocus}
          onOpen={openSession}
          sectionRef={calRef}
        />
        <SeasonGrid people={people} sessions={state.sessions} now={now} todayKey={todayKey} focus={focus} onPick={pickDay} />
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
      {dialog === "password" && <PasswordDialog onClose={() => setDialog(null)} onDone={() => say("Password changed")} />}
    </>
  );
}
