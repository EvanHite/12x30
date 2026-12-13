// Postgres schema. One statement per entry so the Neon HTTP driver can run them.
export const SCHEMA_STATEMENTS: string[] = [
  `create table if not exists users (
    id text primary key,
    name text not null,
    password_hash text not null,
    session_version integer not null default 1,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists work_sessions (
    id integer generated always as identity primary key,
    user_id text not null references users(id) on delete cascade,
    start_at timestamptz not null,
    end_at timestamptz,
    source text not null default 'clock' check (source in ('clock', 'manual')),
    edited_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint work_sessions_end_after_start check (end_at is null or end_at >= start_at)
  )`,
  `create unique index if not exists work_sessions_one_open on work_sessions (user_id) where end_at is null`,
  `create index if not exists work_sessions_user_start on work_sessions (user_id, start_at)`,
  `alter table work_sessions add column if not exists note text`,
];

export { PEOPLE as USERS } from "../people";
