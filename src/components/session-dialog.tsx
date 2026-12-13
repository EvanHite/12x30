"use client";

import { useState } from "react";
import { fmtClock, fmtDayLong, fmtDuration, fromLocalInput, toLocalInput } from "@/lib/format";
import { slotOf } from "@/lib/people";
import { dayKeyOf, startOfDay, type Person, type WorkSession } from "@/lib/stats";
import type { DayKey } from "@/lib/time";
import { Modal } from "./modal";

export type SessionDialogMode =
  /** suggest: the open stretch to prefill, when there is one. */
  | { kind: "add"; day: DayKey; suggest?: { start: number; end: number } | null }
  | { kind: "edit"; session: WorkSession }
  | { kind: "view"; session: WorkSession; owner: Person };

/** What a save sends: times when they changed (always for a new entry), the note when it changed. */
export type SessionChange = { start?: number; end?: number | null; note?: string };

export function SessionDialog({
  mode,
  now,
  onClose,
  onSave,
  onDelete,
}: {
  mode: SessionDialogMode;
  now: number;
  onClose: () => void;
  onSave: (change: SessionChange) => Promise<string | null>;
  onDelete: (session: WorkSession) => Promise<string | null>;
}) {
  if (mode.kind === "view") return <ViewSession session={mode.session} owner={mode.owner} now={now} onClose={onClose} />;
  return <EditSession mode={mode} now={now} onClose={onClose} onSave={onSave} onDelete={onDelete} />;
}

function Tags({ session }: { session: WorkSession }) {
  if (session.source !== "manual" && !session.edited) return null;
  return (
    <p className="tags">
      {session.source === "manual" && <span className="tag">Added by hand</span>}
      {session.edited && <span className="tag">Edited</span>}
    </p>
  );
}

function ViewSession({
  session,
  owner,
  now,
  onClose,
}: {
  session: WorkSession;
  owner: Person;
  now: number;
  onClose: () => void;
}) {
  const end = session.end ?? now;
  return (
    <Modal title={owner.name} onClose={onClose} className={`p${slotOf(owner.id)}`}>
      <p className="view-when">{fmtDayLong(dayKeyOf(session.start))}</p>
      <p className="view-range">
        {fmtClock(session.start)}
        <span className="to">to</span>
        {session.end === null ? "now" : fmtClock(end)}
      </p>
      <p className="view-dur">{fmtDuration(end - session.start)}</p>
      {session.note && <p className="view-note">{session.note}</p>}
      <Tags session={session} />
      <div className="dlg-actions">
        <button type="button" className="btn-p" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

function EditSession({
  mode,
  now,
  onClose,
  onSave,
  onDelete,
}: {
  mode: Exclude<SessionDialogMode, { kind: "view" }>;
  now: number;
  onClose: () => void;
  onSave: (change: SessionChange) => Promise<string | null>;
  onDelete: (session: WorkSession) => Promise<string | null>;
}) {
  const session = mode.kind === "edit" ? mode.session : null;
  const running = session !== null && session.end === null;

  const [initial] = useState(() => {
    if (session) return { start: session.start, end: session.end ?? now };
    // New entry: the hour ending now when adding to today, otherwise 9 to 10 AM that day.
    const day = mode.kind === "add" ? mode.day : dayKeyOf(now);
    if (mode.kind === "add" && mode.suggest) return mode.suggest;
    if (day === dayKeyOf(now)) return { start: now - 3_600_000, end: now };
    const d0 = startOfDay(day);
    return { start: d0 + 5 * 3_600_000, end: d0 + 6 * 3_600_000 };
  });

  const [startText, setStartText] = useState(() => toLocalInput(initial.start));
  const [endText, setEndText] = useState(() => toLocalInput(initial.end));
  const [keepRunning, setKeepRunning] = useState(running);
  const [note, setNote] = useState(session?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A field left as it was keeps its stored seconds, so saving never nudges it into the block before.
  const start = session && startText === toLocalInput(session.start) ? session.start : fromLocalInput(startText);
  const end = keepRunning
    ? null
    : session?.end != null && endText === toLocalInput(session.end)
      ? session.end
      : fromLocalInput(endText);

  let problem: string | null = null;
  if (start === null) problem = "Pick a start";
  else if (!keepRunning && end === null) problem = "Pick an end";
  else if (start > now + 60_000) problem = "Start can't be in the future";
  else if (end !== null && end <= start) problem = "End must be after start";
  else if (end !== null && end > now + 60_000) problem = "End can't be in the future";

  const duration = start !== null ? (end ?? now) - start : 0;
  const maxInput = toLocalInput(now);

  async function save() {
    if (problem || start === null) return;
    // Only what changed is sent, so a note alone never marks the block as Edited.
    const timesChanged = !session || start !== session.start || end !== session.end;
    const noteChanged = note.trim() !== (session?.note ?? "");
    if (!timesChanged && !noteChanged) return onClose();
    setBusy(true);
    setError(null);
    const err = await onSave({ ...(timesChanged ? { start, end } : {}), ...(noteChanged ? { note } : {}) });
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  async function remove() {
    if (!session) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onDelete(session);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <Modal title={session ? "Edit time" : "Add time"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="field">
          <span>Start</span>
          <input
            className="input"
            type="datetime-local"
            value={startText}
            max={maxInput}
            onChange={(e) => {
              setStartText(e.target.value);
              setError(null);
            }}
            required
          />
        </label>
        {running && (
          <label className="check">
            <input
              type="checkbox"
              checked={keepRunning}
              onChange={(e) => {
                setKeepRunning(e.target.checked);
                setError(null);
              }}
            />
            Still clocked in
          </label>
        )}
        {!keepRunning && (
          <label className="field">
            <span>End</span>
            <input
              className="input"
              type="datetime-local"
              value={endText}
              max={maxInput}
              onChange={(e) => {
              setEndText(e.target.value);
              setError(null);
            }}
              required
            />
          </label>
        )}
        <label className="field">
          <span>Note</span>
          <textarea
            className="input note-input"
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setError(null);
            }}
          />
        </label>
        <p className={`dlg-note${problem ? " bad" : ""}`} role={problem ? "alert" : undefined}>
          {problem ?? fmtDuration(Math.max(0, duration))}
        </p>
        {error && (
          <p className="dlg-note bad" role="alert">
            {error}
          </p>
        )}
        {session && <Tags session={session} />}
        <div className="dlg-actions">
          {session && (
            <button type="button" className={`btn-x${confirmDelete ? " armed" : ""}`} onClick={remove} disabled={busy}>
              {confirmDelete ? "Delete for good" : "Delete"}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn-q" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-p" disabled={busy || problem !== null}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
