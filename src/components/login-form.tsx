"use client";

import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { fmtDay } from "@/lib/format";
import { slotOf } from "@/lib/people";
import { FIRST_DAY, LAST_DAY, type Person } from "@/lib/stats";
import { CheckIcon, EyeIcon } from "./icons";
import { Wordmark } from "./topbar";

const LAST_USER_KEY = "x30-last-user";
const noSubscribe = () => () => {};
const readLastUser = () => localStorage.getItem(LAST_USER_KEY);
const noLastUser = () => null;

export function LoginForm({ people }: { people: readonly Person[] }) {
  const lastUser = useSyncExternalStore(noSubscribe, readLastUser, noLastUser);
  const [picked, setWho] = useState<string | null>(null);
  const who = picked ?? (lastUser && people.some((p) => p.id === lastUser) ? lastUser : people[0].id);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);

  function pick(id: string) {
    setWho(id);
    setError(null);
    input.current?.focus();
  }

  function onRadioKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const j = (i + delta + people.length) % people.length;
    setWho(people[j].id);
    radios.current[j]?.focus();
  }

  async function submit() {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    let done = false;
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: who, password }),
      });
      if (res.ok) {
        localStorage.setItem(LAST_USER_KEY, who);
        done = true;
        window.location.replace("/");
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Something went wrong");
      setShake(true);
      setPassword("");
      input.current?.focus();
    } catch {
      setError("Can't reach the server");
    } finally {
      if (!done) setBusy(false);
    }
  }

  const slot = `p${slotOf(who)}`;
  return (
    <form
      className={`login-card${shake ? " shake" : ""}`}
      onAnimationEnd={() => setShake(false)}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Wordmark as="h1" />
      <p className="login-sub">
        {fmtDay(FIRST_DAY)} to {fmtDay(LAST_DAY)}
      </p>
      <div className="pick" role="radiogroup" aria-label="Who are you">
        {people.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={who === p.id}
            tabIndex={who === p.id ? 0 : -1}
            className={`pk p${slotOf(p.id)}`}
            onClick={() => pick(p.id)}
            onKeyDown={(e) => onRadioKey(e, i)}
          >
            <span className="pk-name">{p.name}</span>
            <span className="pk-mark" aria-hidden="true">
              <CheckIcon />
            </span>
          </button>
        ))}
      </div>
      {/* Lets password managers file the password under the right person. */}
      <input className="sr" type="text" name="username" autoComplete="username" value={who} readOnly tabIndex={-1} aria-hidden="true" />
      <div className="field">
        <label htmlFor="pw">Password</label>
        <div className="inwrap">
          <input
            ref={input}
            className="input"
            id="pw"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby="login-error"
          />
          <button type="button" className="peek" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
            <EyeIcon off={show} />
          </button>
        </div>
      </div>
      <button type="submit" className={`go ${slot}`} disabled={busy || !password}>
        {busy ? "Logging in" : "Log in"}
      </button>
      <p className="login-error" id="login-error" role="alert">
        {error}
      </p>
    </form>
  );
}
