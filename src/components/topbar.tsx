"use client";

import { useEffect, useRef, useState } from "react";
import { CHALLENGE } from "@/lib/config";
import { slotOf } from "@/lib/people";
import { challengeDayNumber, FIRST_DAY, type Person, type Phase } from "@/lib/stats";
import { daysBetween, type DayKey } from "@/lib/time";
import { ChevronIcon, LockIcon, LogoutIcon, MoonIcon, SunIcon } from "./icons";
import { useTheme } from "./theme";

export function Wordmark({ as: Tag = "span" }: { as?: "span" | "h1" }) {
  return (
    <Tag className="wordmark" aria-label="12 by 30">
      12<span className="x">×</span>30
    </Tag>
  );
}

/** "Day 12 of 30", "Starts tomorrow", or "30 of 30 done". */
export function dayLabel(phase: Phase, todayKey: DayKey): string {
  if (phase === "before") {
    const until = daysBetween(todayKey, FIRST_DAY);
    const h = CHALLENGE.dayStartHour;
    return until === 1 ? `Starts at ${h % 12 || 12} ${h < 12 ? "AM" : "PM"}` : `Starts in ${until} days`;
  }
  if (phase === "after") return `${CHALLENGE.days} of ${CHALLENGE.days} done`;
  return `Day ${challengeDayNumber(todayKey) ?? 0} of ${CHALLENGE.days}`;
}

function DayLine({ phase, todayKey }: { phase: Phase; todayKey: DayKey }) {
  if (phase === "during") {
    return (
      <span className="dayline">
        Day <b>{challengeDayNumber(todayKey) ?? 0}</b> of {CHALLENGE.days}
      </span>
    );
  }
  return <span className="dayline">{dayLabel(phase, todayKey)}</span>;
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" className="iconbtn" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function AccountMenu({ person, sub, onPassword }: { person: Person; sub: string; onPassword: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      e.preventDefault();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    setOpen(false);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.replace("/login");
  }

  const slot = `p${slotOf(person.id)}`;
  return (
    <div className="acct" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="acct-btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${person.name}, account`}
      >
        <span className={`av ${slot}`} aria-hidden="true">
          {person.name[0]}
        </span>
        <span className="acct-name">{person.name}</span>
        <ChevronIcon dir="down" />
      </button>
      {open && (
        <div className="menu" role="menu" ref={menu} aria-label="Account">
          <div className="menu-who">
            <span className={`av ${slot}`} aria-hidden="true">
              {person.name[0]}
            </span>
            <div>
              <b>{person.name}</b>
              <span>{sub}</span>
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              // Focus the account button first so the dialog hands focus back to it on close.
              button.current?.focus();
              setOpen(false);
              onPassword();
            }}
          >
            <LockIcon />
            Change password
          </button>
          <button type="button" role="menuitem" onClick={logout}>
            <LogoutIcon />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function Topbar({
  me,
  phase,
  todayKey,
  onPassword,
}: {
  me: Person;
  phase: Phase;
  todayKey: DayKey;
  onPassword: () => void;
}) {
  return (
    <header className="shell top">
      <Wordmark as="h1" />
      <DayLine phase={phase} todayKey={todayKey} />
      <div className="top-right">
        <ThemeToggle />
        <AccountMenu person={me} sub={dayLabel(phase, todayKey)} onPassword={onPassword} />
      </div>
    </header>
  );
}
