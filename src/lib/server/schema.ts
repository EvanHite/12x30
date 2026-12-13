import { randomUUID } from "node:crypto";
import type { Statement } from "./db";
import { DEFAULTS } from "../config";

// Run as a single transaction. Renaming the original tables also prevents an
// older deployment's unscoped queries from serving data from other groups.
export function schema(legacyStart?: string, firstUser?: string): Statement[] {
  if (legacyStart && !/^\d{4}-\d{2}-\d{2}$/.test(legacyStart)) throw new Error("Invalid legacy start date");
  const id = randomUUID();
  return [
    ["select pg_advisory_xact_lock(120030)"],
    ["create temporary table x30_upgrade on commit drop as select to_regclass('public.users') is not null as needed"],
    ["alter table if exists users rename to x30_accounts"],
    ["alter table if exists work_sessions rename to x30_sessions"],
    [`create table if not exists x30_accounts (
      id text primary key, name text not null, password_hash text not null,
      session_version integer not null default 1, created_at timestamptz not null default now()
    )`],
    ["create unique index if not exists x30_username on x30_accounts(lower(id))"],
    [`create table if not exists challenges (
      id uuid primary key, creator text not null references x30_accounts(id),
      goal_minutes integer not null check (goal_minutes between 1 and 1440),
      days integer not null check (days between 1 and 365),
      freezes integer not null check (freezes between 0 and days),
      start_day date, invite text unique,
      check ((start_day is null) = (invite is not null))
    )`],
    [`create table if not exists members (
      challenge_id uuid references challenges(id) on delete cascade,
      user_id text references x30_accounts(id), color integer not null check (color between 1 and 6),
      joined_at timestamptz not null default now(), left_at timestamptz,
      primary key(challenge_id, user_id), unique(challenge_id, color)
    )`],
    ["create unique index if not exists one_current_challenge on members(user_id) where left_at is null"],
    [`create table if not exists x30_sessions (
      id integer generated always as identity primary key,
      user_id text not null references x30_accounts(id) on delete cascade,
      start_at timestamptz not null, end_at timestamptz,
      source text not null default 'clock' check (source in ('clock','manual')),
      edited_at timestamptz, created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint work_sessions_end_after_start check (end_at is null or end_at >= start_at)
    )`],
    ["alter table x30_sessions add column if not exists note text"],
    ["alter table x30_sessions add column if not exists challenge_id uuid"],
    [`do $$ begin
      if (select needed from x30_upgrade) and exists(select from x30_accounts) then
        if (select count(*) from x30_accounts) <> 2 then raise exception 'Unexpected legacy members'; end if;
      end if;
    end $$`],
    // A fresh installation has no accounts. An upgrade must specify the original day 1.
    [`insert into challenges(id, creator, goal_minutes, days, freezes, start_day)
      select $1, id, $2, $3, $4, $5::date from x30_accounts
      where (select needed from x30_upgrade) and ($6::text is null or id = $6)
      order by id limit 1`,
      [id, DEFAULTS.goalMinutes, DEFAULTS.days, DEFAULTS.freezes, legacyStart || null, firstUser || null]],
    [`insert into members(challenge_id, user_id, color)
      select $1, id, row_number() over(order by (id = $2) desc nulls last, id)
      from x30_accounts where exists(select from challenges where id = $1)`, [id, firstUser || null]],
    [`update x30_sessions set challenge_id = $1 where challenge_id is null
      and exists(select from challenges where id = $1)`, [id]],
    [`do $$ begin
      if (select needed from x30_upgrade) and exists(select from x30_accounts)
        and not exists(select from members) then raise exception 'Legacy owner missing'; end if;
    end $$`],
    ["alter table x30_sessions alter column challenge_id set not null"],
    [`do $$ begin
      if not exists(select from pg_constraint where conname='session_member' and conrelid='x30_sessions'::regclass) then
        alter table x30_sessions add constraint session_member foreign key(challenge_id,user_id)
          references members(challenge_id,user_id);
      end if;
    end $$`],
    ["create unique index if not exists work_sessions_one_open on x30_sessions(user_id) where end_at is null"],
    ["create index if not exists x30_group_sessions on x30_sessions(challenge_id,start_at)"],
    ["create index if not exists work_sessions_user_start on x30_sessions(user_id,start_at)"],
  ];
}
