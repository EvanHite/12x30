"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiError, StatePayload } from "@/lib/types";

const POLL_MS = 15_000;

/**
 * Loads the shared state, keeps it fresh (poll + focus), and runs writes.
 * Responses are applied in request order, and polls are ignored while a write is in flight,
 * so an older read can never undo a newer write.
 */
export function useAppState() {
  const [state, setState] = useState<StatePayload | null>(null);
  const [loadFailed, setLoadFailed] = useState<null | "offline" | "server">(null);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const noticeSeq = useRef(0);
  const say = useCallback((text: string) => setNotice({ text, id: ++noticeSeq.current }), []);
  const offset = useRef(0);
  const seq = useRef(0);
  const applied = useRef(0);
  const writes = useRef(0);
  const build = useRef<string | null>(null);
  /** Bumped on every write, so a poll sent before or during one is dropped. */
  const writeGen = useRef(0);

  const apply = useCallback((next: StatePayload, id: number, sentAt: number) => {
    if (id < applied.current) return;
    applied.current = id;
    // A new deploy went live while this page was open: reload to pick up the new code.
    if (build.current && next.build !== build.current && writes.current === 0) return window.location.reload();
    build.current = next.build;
    const receivedAt = Date.now();
    offset.current = next.now - (sentAt + receivedAt) / 2;
    setState(next);
  }, []);

  const loaded = useCallback((f: null | "offline" | "server") => setLoadFailed(f), []);

  const signedOut = useCallback(() => {
    window.location.replace("/login" + window.location.search);
  }, []);

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    const sentAt = Date.now();
    const gen = writeGen.current;
    const busy = writes.current > 0;
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 401) return signedOut();
      loaded(res.ok ? null : "server");
      if (!res.ok || busy || writes.current > 0 || gen !== writeGen.current) return;
      apply((await res.json()) as StatePayload, id, sentAt);
    } catch {
      // offline or a cold start hiccup; the next poll retries
      loaded("offline");
    }
  }, [apply, loaded, signedOut]);

  useEffect(() => {
    // The first load runs as a task like every later poll, so state only changes from callbacks.
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const wake = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
  }, [refresh]);

  /** Server-synced clock. */
  const now = useCallback(() => Date.now() + offset.current, []);

  const write = useCallback(
    async (
      url: string,
      method: "POST" | "PATCH" | "DELETE",
      body?: unknown,
      optimistic?: (s: StatePayload) => StatePayload,
      silent = false,
    ): Promise<string | null> => {
      const id = ++seq.current;
      const sentAt = Date.now();
      writes.current++;
      writeGen.current++;
      const before = state;
      if (optimistic) setState((s) => (s ? optimistic(s) : s));
      try {
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId: state?.challenge?.id, ...body as object }),
        });
        if (res.status === 401) {
          signedOut();
          return "Signed out";
        }
        const data = (await res.json().catch(() => null)) as (StatePayload & ApiError) | null;
        if (res.ok && data) {
          apply(data, id, sentAt);
          return null;
        }
        if (data?.state) apply(data.state, id, sentAt);
        else if (optimistic && before) setState(before);
        const error = data?.error ?? "Something went wrong";
        if (!silent) say(error);
        return error;
      } catch {
        if (optimistic && before) setState(before);
        const error = "Can't reach the server";
        if (!silent) say(error);
        return error;
      } finally {
        writes.current--;
      }
    },
    [apply, say, signedOut, state],
  );

  const clearNotice = useCallback(() => setNotice(null), []);

  return { state, loadFailed, now, refresh, write, notice, say, clearNotice };
}

/** Re-renders every `everyMs`, aligned to the wall clock, and returns the synced time. */
export function useNow(now: () => number, everyMs: number): number {
  const [t, setT] = useState(() => now());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      const current = now();
      setT(current);
      timer = window.setTimeout(tick, everyMs - (current % everyMs) + 5);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [now, everyMs]);
  return t;
}
