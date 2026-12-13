"use client";

import { useState, useSyncExternalStore } from "react";
import { EyeIcon } from "./icons";
import { Wordmark } from "./topbar";

const subscribe = () => () => {};
const invited = () => new URLSearchParams(window.location.search).has("invite");

export function LoginForm() {
  const viaInvite = useSyncExternalStore(subscribe, invited, () => false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const signup = choice ?? viaInvite;
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const res = await fetch(signup ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: fields.get("username"), password: fields.get("password") }),
      });
      if (res.ok) {
        window.location.replace("/" + window.location.search);
        return;
      }
      setError((await res.json()).error || "Try again");
    } catch {
      setError("Can't reach the server");
    }
    setBusy(false);
  }

  return (
    <form className="login-card" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
      <Wordmark as="h1" />
      <p className="login-sub">
        {viaInvite ? "Join a challenge" : signup ? "Create your account" : "Log in to your account"}
      </p>
      <label className="field">
        <span>Username</span>
        <input className="input" name="username" autoComplete="username" autoCapitalize="none"
          autoCorrect="off" spellCheck={false} required maxLength={signup ? 24 : undefined} />
      </label>
      <div className="field">
        <label htmlFor="pw">Password</label>
        <div className="inwrap">
          <input className="input" id="pw" name="password" type={show ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"} required
            minLength={signup ? 8 : undefined} placeholder={signup ? "At least 8 characters" : undefined} />
          <button type="button" className="peek" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>
            <EyeIcon off={show} />
          </button>
        </div>
      </div>
      {error && <p className="login-error" role="alert">{error}</p>}
      <button type="submit" className="go" disabled={busy}>
        {signup ? "Sign up" : "Log in"}
      </button>
      <button type="button" className="switch-auth" disabled={busy}
        onClick={() => { setChoice(!signup); setError(""); setShow(false); }}>
        {signup ? "Already have an account? " : "New to 12×30? "}<b>{signup ? "Log in" : "Sign up"}</b>
      </button>
    </form>
  );
}
