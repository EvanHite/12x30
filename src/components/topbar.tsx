"use client";

import { useEffect, useRef, useState } from "react";
import type { Rules } from "@/lib/config";
import { challengeDayNumber, phaseAt, type Person } from "@/lib/stats";
import { type DayKey } from "@/lib/time";
import { ChevronIcon, LeaveIcon, LockIcon, LogoutIcon, MoonIcon, SunIcon } from "./icons";
import { useTheme } from "./theme";

export function Wordmark({ as: Tag = "span" }: { as?: "span" | "h1" }) {
  return (
    <Tag className="wordmark" aria-label="12 by 30">
      12<span className="x">×</span>30
    </Tag>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button type="button" className="iconbtn" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function AccountMenu({ person, sub, onPassword, onLeave }: { person: Person; sub: string; onPassword: () => void; onLeave?: () => void }) {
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

  const slot = `p${person.color}`;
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
          {onLeave && (
            <button
              type="button"
              role="menuitem"
              className="menu-leave"
              aria-haspopup="dialog"
              onClick={() => {
                button.current?.focus();
                setOpen(false);
                onLeave();
              }}
            >
              <LeaveIcon />
              Leave challenge
            </button>
          )}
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
  me, rules, now, todayKey, onPassword, onLeave,
}: {
  me: Person;
  rules: Rules | null;
  now: number;
  todayKey: DayKey;
  onPassword: () => void;
  onLeave?: () => void;
}) {
  const day = rules && challengeDayNumber(todayKey, rules);
  const label = !rules ? "" : phaseAt(now, rules) === "after" ? `${rules.days} of ${rules.days} done`
    : day ? `Day ${day} of ${rules.days}` : "Starts soon";
  return (
    <header className="shell top">
      <Wordmark as="h1" />
      {rules && <span className="dayline">{day ? <>Day <b>{day}</b> of {rules.days}</> : label}</span>}
      <div className="top-right">
        <ThemeToggle />
        <AccountMenu person={me} sub={label} onPassword={onPassword} onLeave={onLeave} />
      </div>
    </header>
  );
}
