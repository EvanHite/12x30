import "server-only";
import { dayKeyOf } from "../stats";
import { lockAccount, uniqueConflict, validId } from "./challenges";
import { getDb } from "./db";

export interface UserRow {
  id: string;
  name: string;
  password_hash: string;
  session_version: number;
}

export async function findUser(id: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(
    "select id, name, password_hash, session_version from x30_accounts where id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function findUserByLogin(login: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(
    "select id, name, password_hash, session_version from x30_accounts where lower(id) = lower($1) or lower(name) = lower($1) limit 1",
    [login.trim()],
  );
  return rows[0] ?? null;
}

export async function setPasswordHash(userId: string, hash: string): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ session_version: number }>(
    "update x30_accounts set password_hash = $2, session_version = session_version + 1 where id = $1 returning session_version",
    [userId, hash],
  );
  return rows[0].session_version;
}

export async function createUser(name: string, hash: string) {
  const db = await getDb();
  const [user] = await db.query<Pick<UserRow, "id" | "session_version">>(
    `insert into x30_accounts(id,name,password_hash)
     select lower($1), $1, $2 where not exists(select from x30_accounts where lower(name)=lower($1))
     on conflict do nothing returning id,session_version`, [name, hash]);
  return user;
}

type Action = { kind: "in" | "out" } | { kind: "delete"; id: number } |
  { kind: "note"; id: number; note: string | null } |
  { kind: "edit"; id: number; start: number; end: number | null; note?: string | null };

const iso = (ms: number) => new Date(ms).toISOString();

// The account row lock serializes clock changes with edits, leave and reassignment.
// Match both the signed-in member and the board the client is looking at.
export async function writeSession(user: string, group: unknown, now: number, action: Action) {
  if (!validId(group)) return false;
  const db = await getDb();
  const args: unknown[] = [user, group, dayKeyOf(now)];
  const active = `select 1 from members m join challenges c on c.id=m.challenge_id
    where m.user_id=$1 and m.challenge_id=$2 and m.left_at is null
      and $3::date >= c.start_day and $3::date < c.start_day+c.days`;
  const mine = `user_id=$1 and challenge_id=$2 and exists(${active})`;
  let sql: string;
  switch (action.kind) {
    case "in":
      args.push(iso(now));
      sql = `insert into x30_sessions(user_id,challenge_id,start_at)
        select $1,$2,$4::timestamptz where exists(${active})`;
      break;
    case "out":
      args.push(iso(now));
      sql = `update x30_sessions set end_at=greatest($4,start_at),updated_at=now()
        where ${mine} and end_at is null`;
      break;
    case "delete":
      args.push(action.id);
      sql = `delete from x30_sessions where ${mine} and id=$4`;
      break;
    case "note":
      args.push(action.id,action.note);
      sql = `update x30_sessions set note=$5,updated_at=now() where ${mine} and id=$4`;
      break;
    case "edit":
      args.push(action.id,iso(action.start),action.end === null ? null : iso(action.end),
        action.note !== undefined, action.note ?? null);
      // Inputs have minute precision. Snap to a preceding clock-out in that minute.
      sql = `with input as (
        select coalesce(max(end_at),$5::timestamptz) as a, $6::timestamptz as b
        from x30_sessions where user_id=$1 and id<>$4 and start_at<$5
          and end_at>$5 and end_at<$5::timestamptz + interval '1 minute'
      ) update x30_sessions set start_at=a,end_at=b,updated_at=now(),
          note=case when $7::boolean then $8 else note end,
          edited_at=case when start_at<>a or end_at is distinct from b then now() else edited_at end
        from input where ${mine} and id=$4 and (b is not null or end_at is null)
          and (b is null or b>a)
          and a >= (select start_day::timestamp at time zone 'America/New_York' from challenges where id=$2)
          and not exists(select from x30_sessions o where o.user_id=$1 and o.id<>$4
            and o.start_at<coalesce(b,'infinity'::timestamptz)
            and coalesce(o.end_at,'infinity'::timestamptz)>a)`;
      break;
  }
  try {
    const [, changed] = await db.batch([lockAccount(user), [sql + " returning id", args]]);
    return changed.length === 1;
  } catch (error) {
    if (uniqueConflict(error)) return false;
    throw error;
  }
}
