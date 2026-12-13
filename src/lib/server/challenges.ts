import { randomBytes, randomUUID } from "node:crypto";
import { validGoals } from "../config";
import { validColor } from "../people";
import { dayKeyOf, type Person, type WorkSession } from "../stats";
import type { Challenge, Invite, StatePayload } from "../types";
import type { Db, Statement } from "./db";

export const validId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

export const validToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{32}$/.test(value);

const settings = `c.goal_minutes as "goalMinutes", c.days, c.freezes`;

// The invite preview deliberately excludes the roster, sessions and notes.
export async function preview(db: Db, token: string): Promise<Invite | null> {
  if (!validToken(token)) return null;
  const [row] = await db.query<Invite>(
    `select ${settings}, u.name as host,
       array(select color from members where challenge_id = c.id) as taken
     from challenges c join x30_accounts u on u.id = c.creator where c.invite = $1`, [token]);
  return row ?? null;
}

export async function readGroup(db: Db, user: string): Promise<Pick<StatePayload, "challenge" | "users" | "sessions">> {
  // A single snapshot prevents a membership change mid-request from mixing groups.
  const [row] = await db.query<Challenge & { people: Person[]; logs: WorkSession[] | null }>(
    `select c.id, c.creator, c.start_day::text as start, c.invite, ${settings},
       (select json_agg(json_build_object(
          'id',u.id,'name',u.name,'color',m.color,'leftAt',round(extract(epoch from m.left_at)*1000)
        ) order by m.joined_at, m.color)
        from members m join x30_accounts u on u.id=m.user_id where m.challenge_id=c.id) as people,
       (select json_agg(json_build_object(
          'id',s.id,'userId',s.user_id,'start',round(extract(epoch from s.start_at)*1000),
          'end',round(extract(epoch from s.end_at)*1000),'source',s.source,
          'edited',s.edited_at is not null,'note',s.note
        ) order by s.start_at,s.id) from x30_sessions s where s.challenge_id=c.id) as logs
     from members mine join challenges c on c.id=mine.challenge_id
     where mine.user_id=$1 and mine.left_at is null`, [user]);
  if (!row) return { challenge: null, users: [], sessions: [] };
  const { people, logs, ...challenge } = row;
  return { challenge, users: people, sessions: logs ?? [] };
}

export function uniqueConflict(error: unknown): boolean {
  return (error as { code?: string })?.code === "23505";
}

export function lockAccount(user: string): Statement {
  return ["select id from x30_accounts where id=$1 for update", [user]];
}

// Finished boards remain visible until their person chooses a new challenge.
// Release their slot and stop any forgotten clock exactly at the last midnight.
function releaseFinished(user: string, day: string, token: string | null = null): Statement {
  return [`with ended as (
      update members m set left_at = ((c.start_day + c.days)::timestamp at time zone 'America/New_York')
      from challenges c where c.id=m.challenge_id and m.user_id=$1 and m.left_at is null
        and c.start_day + c.days <= $2::date
        and ($3::text is null or exists(select from challenges where invite=$3))
      returning m.challenge_id, m.left_at
    ) update x30_sessions s set end_at=greatest(s.start_at,e.left_at), updated_at=now()
      from ended e where s.challenge_id=e.challenge_id and s.user_id=$1 and s.end_at is null`, [user, day, token]];
}

export class ChallengeError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

export async function changeGroup(
  db: Db, user: string, now: number, action: string, body: Record<string, unknown>,
) {
  const day = dayKeyOf(now);
  const { color, id, token } = body;
  const steps: Statement[] = [lockAccount(user)];
  if (action === "create" || action === "join") {
    if (!validColor(color)) throw new ChallengeError("Choose an available color", 400);
    if (action === "create") {
      const { goalMinutes, days, freezes } = body;
      if (!validGoals({ goalMinutes, days, freezes }))
        throw new ChallengeError("Check your hours, days and freezes", 400);
      const group = randomUUID();
      steps.push(
        releaseFinished(user, day),
        [`insert into challenges(id,creator,goal_minutes,days,freezes,invite)
          values ($1,$2,$3,$4,$5,$6)`, [group, user, goalMinutes, days, freezes, randomBytes(24).toString("base64url")]],
        ["insert into members(challenge_id,user_id,color) values ($1,$2,$3) returning color", [group, user, color]],
      );
    } else {
      if (!validToken(token)) throw new ChallengeError("This invite is no longer available", 404);
      steps.push(
        ["select id from challenges where invite=$1 for update", [token]],
        releaseFinished(user, day, token),
        [`insert into members(challenge_id,user_id,color)
          select id,$2,$3 from challenges where invite=$1 and start_day is null returning color`, [token,user,color]],
      );
    }
  } else {
    if (!validId(id)) throw new ChallengeError("Challenge not found", 404);
    if (action === "start") {
      steps.push([`update challenges set start_day=$3, invite=null
        where id=$1 and creator=$2 and start_day is null returning id`, [id, user, day]]);
    } else if (action === "leave") {
      const at = new Date(now).toISOString();
      steps.push(
        ["select id from challenges where id=$1 for update", [id]],
        // Cancel a pending lobby when the creator leaves. Running groups keep their history.
        [`with cancelled as (
           delete from challenges where id=$1 and creator=$2 and start_day is null returning id
         ), withdrawn as (
           delete from members m using challenges c where m.user_id=$2 and m.challenge_id=$1
             and c.id=m.challenge_id and c.start_day is null and c.creator<>$2 returning m.user_id
         ), departed as (
           update members m set left_at=$3 from challenges c where c.id=m.challenge_id
             and m.user_id=$2 and m.challenge_id=$1 and m.left_at is null
             and c.start_day + c.days > $4::date returning m.user_id
         ), stopped as (
           update x30_sessions set end_at=greatest(start_at,$3),updated_at=now()
           where challenge_id=$1 and user_id in (select user_id from departed) and end_at is null
         ) select 1 from cancelled union all select 1 from withdrawn union all select 1 from departed`, [id,user,at,day]],
      );
    } else throw new ChallengeError("Unknown action", 400);
  }

  try {
    const result = await db.batch(steps);
    if (!result.at(-1)?.length)
      throw new ChallengeError(action === "join" ? "This invite has closed" : "This action is no longer available");
  } catch (err) {
    if (!uniqueConflict(err)) throw err;
    if ((err as { constraint?: string }).constraint === "members_challenge_id_color_key")
      throw new ChallengeError("That color was just taken. Pick another.");
    throw new ChallengeError("Leave your current challenge first");
  }
}
