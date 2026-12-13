"use client";

import { useEffect, useRef, useState } from "react";
import { fmtClock, fmtDuration } from "@/lib/format";
import type { WorkSession } from "@/lib/stats";
import { Modal } from "./modal";

const NOTE_MAX = 2000;

/** Asked right after clocking out. The clock already stopped; this only adds the note. */
export function NoteDialog({
  session,
  onClose,
  onSave,
}: {
  session: WorkSession & { end: number };
  onClose: () => void;
  onSave: (note: string) => Promise<string | null>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // Runs after the dialog opens (the Modal's effect is a child's, so it runs first).
  useEffect(() => box.current?.focus(), []);

  async function save() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const err = await onSave(text);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <Modal title="What did you get done?" onClose={onClose}>
      <p className="view-when">
        {fmtDuration(session.end - session.start)}, {fmtClock(session.start)} to {fmtClock(session.end)}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <textarea
          ref={box}
          className="input note-input"
          aria-label="Note"
          rows={3}
          maxLength={NOTE_MAX}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            // Enter saves; Shift+Enter starts a new line.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void save();
            }
          }}
        />
        {error && (
          <p className="dlg-note bad" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <span className="spacer" />
          <button type="button" className="btn-q" onClick={onClose} disabled={busy}>
            Skip
          </button>
          <button type="submit" className="btn-p" disabled={busy || !text.trim()}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
