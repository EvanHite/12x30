"use client";

import { useState } from "react";
import { Modal } from "./modal";

export function PasswordDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      if (res.status === 401) {
        window.location.replace("/login");
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Something went wrong");
        return;
      }
      onDone();
      onClose();
    } catch {
      setError("Can't reach the server");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Change password" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="field">
          <span>Current password</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>New password</span>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            minLength={8}
            placeholder="8 or more characters"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
          />
        </label>
        <p className="dlg-note bad" role={error ? "alert" : undefined}>
          {error}
        </p>
        <div className="dlg-actions">
          <button type="button" className="btn-q" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-p" disabled={busy || !current || next.length < 8}>
            Save password
          </button>
        </div>
      </form>
    </Modal>
  );
}
