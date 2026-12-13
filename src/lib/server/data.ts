import "server-only";
import type { WorkSession } from "../stats";
import { getDb } from "./db";

export interface UserRow {
  id: string;
  name: string;
  password_hash: string;
  session_version: number;
}

const SESSION_COLS = `
  id::int as id,
  user_id as "userId",
  round(extract(epoch from start_at) * 1000)::float8 as start,
  case when end_at is null then null else round(extract(epoch from end_at) * 1000)::float8 end as "end",
  source,
  (edited_at is not null) as edited,
  note`;

const iso = (ms: number) => new Date(ms).toISOString();

export async function listUsers(): Promise<UserRow[]> {
  const db = await getDb();
  return db.query<UserRow>("select id, name, password_hash, session_version from users order by id");
}

export async function findUser(id: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(
    "select id, name, password_hash, session_version from users where id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function findUserByLogin(login: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(
    "select id, name, password_hash, session_version from users where lower(id) = lower($1) or lower(name) = lower($1) limit 1",
    [login.trim()],
  );
  return rows[0] ?? null;
}

export async function setPasswordHash(userId: string, hash: string): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ session_version: number }>(
    "update users set password_hash = $2, session_version = session_version + 1 where id = $1 returning session_version",
    [userId, hash],
  );
  return rows[0].session_version;
}

export async function listSessions(): Promise<WorkSession[]> {
  const db = await getDb();
  return db.query<WorkSession>(`select ${SESSION_COLS} from work_sessions order by start_at, id`);
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  return e?.code === "23505" || /work_sessions_one_open|duplicate key/i.test(e?.message ?? "");
}

/** false when already clocked in */
export async function clockIn(userId: string, at: number): Promise<boolean> {
  const db = await getDb();
  try {
    const rows = await db.query(
      `insert into work_sessions (user_id, start_at, source)
       select $1, $2::timestamptz, 'clock'
       where not exists (select 1 from work_sessions where user_id = $1 and end_at is null)
       returning id`,
      [userId, iso(at)],
    );
    return rows.length === 1;
  } catch (err) {
    if (isUniqueViolation(err)) return false;
    throw err;
  }
}

/** false when not clocked in */
export async function clockOut(userId: string, at: number): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query(
    `update work_sessions
     set end_at = greatest($2::timestamptz, start_at), updated_at = now()
     where user_id = $1 and end_at is null
     returning id`,
    [userId, iso(at)],
  );
  return rows.length === 1;
}

const OVERLAP = `
  select 1 from work_sessions o
  where o.user_id = $1 and o.id <> $2
    and o.start_at < coalesce($4::timestamptz, 'infinity'::timestamptz)
    and coalesce(o.end_at, 'infinity'::timestamptz) > $3::timestamptz`;

export type WriteResult = "ok" | "overlap" | "not-found";

/**
 * Typed times are whole minutes but clock times carry seconds, so a start typed as 6:30
 * can sit inside a block that ended at 6:30:45. Move such a start up to that end.
 */
async function snapStart(userId: string, id: number, start: number): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ end: number | null }>(
    `select round(extract(epoch from max(end_at)) * 1000)::float8 as "end" from work_sessions
     where user_id = $1 and id <> $2 and start_at < $3::timestamptz
       and end_at > $3::timestamptz and end_at < $3::timestamptz + interval '1 minute'`,
    [userId, id, iso(start)],
  );
  const end = rows[0]?.end;
  return typeof end === "number" && end > start ? end : start;
}

export async function addSession(userId: string, start: number, end: number, note: string | null = null): Promise<WriteResult> {
  start = await snapStart(userId, -1, start);
  if (end <= start) return "overlap";
  const db = await getDb();
  const rows = await db.query(
    `insert into work_sessions (user_id, start_at, end_at, source, note)
     select $1, $3::timestamptz, $4::timestamptz, 'manual', $5
     where not exists (${OVERLAP})
     returning id`,
    [userId, -1, iso(start), iso(end), note],
  );
  return rows.length === 1 ? "ok" : "overlap";
}

/** end null keeps a running session running; a finished session cannot be reopened. */
export async function updateSession(
  userId: string,
  id: number,
  start: number,
  end: number | null,
): Promise<WriteResult | "cannot-reopen"> {
  const db = await getDb();
  const current = await db.query<{ open: boolean }>(
    "select (end_at is null) as open from work_sessions where id = $1 and user_id = $2",
    [id, userId],
  );
  if (current.length === 0) return "not-found";
  if (end === null && !current[0].open) return "cannot-reopen";
  start = await snapStart(userId, id, start);
  if (end !== null && end <= start) return "overlap";
  const rows = await db.query(
    `update work_sessions
     set start_at = $3::timestamptz, end_at = $4::timestamptz, updated_at = now(),
         edited_at = case
           when start_at is distinct from $3::timestamptz or end_at is distinct from $4::timestamptz then now()
           else edited_at
         end
     where id = $2 and user_id = $1 and not exists (${OVERLAP})
     returning id`,
    [userId, id, iso(start), end === null ? null : iso(end)],
  );
  return rows.length === 1 ? "ok" : "overlap";
}

/** A note never marks a session as edited: only changed times do. */
export async function setNote(userId: string, id: number, note: string | null): Promise<WriteResult> {
  const db = await getDb();
  const rows = await db.query(
    "update work_sessions set note = $3, updated_at = now() where id = $1 and user_id = $2 returning id",
    [id, userId, note],
  );
  return rows.length === 1 ? "ok" : "not-found";
}

export async function deleteSession(userId: string, id: number): Promise<WriteResult> {
  const db = await getDb();
  const rows = await db.query("delete from work_sessions where id = $1 and user_id = $2 returning id", [id, userId]);
  return rows.length === 1 ? "ok" : "not-found";
}
