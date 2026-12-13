// Local-only database: embedded Postgres (PGlite), so local testing never touches the real data.
// DEV_DB=memory gives a fresh database per server start. DEV_FIXTURES=1 fills it with a varied
// mid-challenge data set (pair it with DEV_NOW=2027-01-12T15:53:00-05:00).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { TIME_ZONE } from "../config";
import { addDays, parseDayKey, zonedTimeToMs } from "../time";
import type { Db } from "./db";
import { hashPassword } from "./password";
import { schema } from "./schema";

/** Test password for both local users. Never used in production. */
export const DEV_PASSWORD = "demo-local";

const start = process.env.NEXT_PUBLIC_CHALLENGE_START || "2027-01-01";
const demoId = "486c1850-d463-4064-8cb1-ea32cc68b853";

export function localDb(pg: PGlite): Db {
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    batch: (steps) => pg.transaction(async (tx) => {
      const results = [];
      for (const [text, args] of steps) results.push((await tx.query<Record<string, unknown>>(text, args)).rows);
      return results;
    }),
  };
}

export async function createDevDb(): Promise<Db> {
  const memory = process.env.DEV_DB === "memory";
  const dir = path.join(process.cwd(), ".data", "pglite");
  if (!memory) mkdirSync(dir, { recursive: true });
  const pg = memory ? new PGlite() : new PGlite(dir);
  await pg.waitReady;
  const db = localDb(pg);
  await db.batch(schema(start));
  if (process.env.DEV_FIXTURES === "1" && !(await db.query("select 1 from x30_accounts limit 1")).length) {
    const hash = await hashPassword(process.env.DEV_PASSWORD ?? DEV_PASSWORD);
    await db.batch([
      ["insert into x30_accounts(id,name,password_hash) values ('alex','Alex',$1),('sam','Sam',$1)", [hash]],
      ["insert into challenges values ($1,'alex',720,30,3,$2,null)", [demoId, start]],
      ["insert into members(challenge_id,user_id,color) values ($1,'alex',1),($1,'sam',2)", [demoId]],
    ]);
    await insertFixtures(pg);
  }
  return db;
}

type Span = [start: string, end: string | null, flags?: "manual" | "edited"];

// Day index 1 = the challenge start. Times are local; an end earlier than the start means the next morning.
const FIRST_SAMPLE: Record<number, Span[]> = {
  0: [["20:00", "22:00"]],
  1: [["07:50", "12:30"], ["13:10", "20:05"]],
  2: [["08:30", "13:00"], ["13:45", "21:30"]],
  3: [["09:00", "12:00"], ["12:40", "18:00"], ["19:00", "23:20"]],
  4: [["07:30", "19:45"]],
  5: [["10:00", "14:00"], ["15:00", "22:15"], ["23:00", "01:40"]],
  6: [["08:00", "08:10", "manual"], ["08:30", "13:30"], ["14:15", "21:40"]],
  7: [["09:20", "15:00"], ["16:00", "23:59"]],
  8: [["07:45", "19:50"]],
  9: [["09:10", "14:00"], ["14:40", "22:05"], ["22:30", "00:40"]],
  10: [["08:30", "12:00"], ["13:00", "18:30"]],
  11: [["10:00", "16:00"], ["17:00", "23:30"]],
  12: [["08:12", null]],
};

const SECOND_SAMPLE: Record<number, Span[]> = {
  1: [["09:00", "17:30"], ["18:15", "22:00"]],
  2: [["10:00", "18:00"], ["19:00", "23:15"]],
  3: [["08:30", "12:30"], ["13:15", "21:40"]],
  4: [["11:00", "15:00"], ["15:30", "01:45"]],
  5: [["09:00", "21:20"]],
  6: [["12:00", "18:00"], ["19:00", "01:30"]],
  7: [["02:30", "05:30"], ["10:00", "19:00"]],
  9: [["09:00", "13:00"], ["14:00", "22:30", "edited"]],
  10: [["08:00", "20:30"]],
  11: [["11:30", "16:00"], ["16:30", "00:15"]],
  12: [["08:05", "14:10"]],
};

function at(dayIndex: number, hhmm: string): number {
  const key = addDays(start, dayIndex - 1);
  const { year, month, day } = parseDayKey(key);
  const [h, m] = hhmm.split(":").map(Number);
  return zonedTimeToMs(year, month, day, h, m, TIME_ZONE);
}

async function insertFixtures(pg: PGlite) {
  for (const [userId, table] of [
    ["alex", FIRST_SAMPLE],
    ["sam", SECOND_SAMPLE],
  ] as const) {
    for (const [dayStr, spans] of Object.entries(table)) {
      const dayIndex = Number(dayStr);
      for (const [s, e, flag] of spans) {
        const start = at(dayIndex, s);
        let end: number | null = e === null ? null : at(dayIndex, e);
        if (end !== null && end <= start) end = at(dayIndex + 1, e!);
        await pg.query(
          `insert into x30_sessions (challenge_id, user_id, start_at, end_at, source, edited_at)
           values ($6, $1, $2::timestamptz, $3::timestamptz, $4, $5::timestamptz)`,
          [
            userId,
            new Date(start).toISOString(),
            end === null ? null : new Date(end).toISOString(),
            flag === "manual" ? "manual" : "clock",
            flag === "edited" ? new Date(end ?? start).toISOString() : null,
            demoId,
          ],
        );
      }
    }
  }
}
