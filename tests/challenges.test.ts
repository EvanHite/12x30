import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { schema } from "../src/lib/server/schema";
import { localDb } from "../src/lib/server/dev-db";
import { changeGroup, preview, readGroup } from "../src/lib/server/challenges";
import { startOfDay, summarize } from "../src/lib/stats";
import { HOUR_MS } from "../src/lib/config";

test("transactional upgrade keeps passwords, clocks, notes, and both streaks", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const db = localDb(pg);
  await pg.exec(`create table users(id text primary key, name text, password_hash text, session_version integer);
    insert into users values ('a','A','hash1',4),('b','B','hash2',5);
    create table work_sessions(id integer generated always as identity primary key,
      user_id text references users(id), start_at timestamptz, end_at timestamptz,
      source text default 'clock', edited_at timestamptz, note text);
    insert into work_sessions (user_id,start_at,end_at,note)
      select id, d, d + interval '12 hours','note' from users,
        generate_series('2027-01-01 13:00Z'::timestamptz,'2027-01-03 13:00Z',interval '1 day') as d;
    insert into work_sessions (user_id,start_at,end_at)
      select id,'2027-01-04 13:00Z','2027-01-04 16:00Z' from users;
    insert into work_sessions(user_id,start_at) values ('b','2027-01-05 14:00Z');`);
  await assert.rejects(db.batch(schema()));
  await assert.rejects(db.batch(schema("2027-01-01","unknown")));
  await db.batch(schema("2027-01-01","b"));
  await db.batch(schema("2027-01-01","b"));
  const { users, sessions, challenge } = await readGroup(db, "a");
  assert.equal(users[0].id, "b");
  assert.equal(sessions.length, 9);
  assert.equal(sessions[0].note, "note");
  assert.equal(sessions.at(-1)?.end, null);
  assert.equal((await db.query("select * from x30_accounts where id='b'"))[0].session_version, 5);
  assert.ok(challenge?.start);
  for (const p of users) {
    const s = summarize(sessions, p.id, startOfDay("2027-01-05") + 10 * HOUR_MS, { ...challenge, start: challenge.start });
    assert.deepEqual([s.streak,s.daysHit,s.freezesLeft], [3,3,2]);
    assert.deepEqual([...s.frozen], ["2027-01-04"]);
  }
});

test("group privacy, color and membership races, start, leave, and finish", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const db = localDb(pg);
  await db.batch(schema());
  await db.query("insert into x30_accounts(id,name,password_hash) select i::text,i::text,'test' from generate_series(1,12) i");
  await db.batch(schema());
  const now = startOfDay("2027-01-01") + HOUR_MS;
  const opts = { goalMinutes: 90, days: 2, freezes: 1, color: 1 };
  const create = (u: string) => changeGroup(db,u,now,"create",opts);
  await Promise.all([create("1"),create("2")]);
  const group = async (u: string) => (await readGroup(db,u)).challenge!;
  const { id, invite } = await group("1");
  const second = await group("2");
  const join = (u: string, color: number, token=invite) => changeGroup(db,u,now,"join",{token,color});
  assert.deepEqual((await preview(db, invite!))?.taken,[1]);
  await assert.rejects(join("2",3));
  await assert.rejects(join("3",1));
  await assert.rejects(join("3",7));
  await assert.rejects(create("1"));
  const race = await Promise.allSettled([join("3",2),join("4",2)]);
  assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
  const simultaneous = await Promise.allSettled([join("5",3),join("5",3,second.invite)]);
  assert.equal(simultaneous.filter(r=>r.status==="fulfilled").length,1);
  if ((await group("5")).id!==id) await join("10",3);
  for (const color of [4,5,6]) await join(String(color+2), color);
  assert.equal((await readGroup(db,"1")).users.length,6);
  await assert.rejects(join("9",5));
  await assert.rejects(changeGroup(db,"6",now,"start",{id}));
  await changeGroup(db,"1",now,"start",{id});
  assert.equal(await preview(db,invite!),null);
  await assert.rejects(join("9",4));
  await db.query("insert into x30_sessions(challenge_id,user_id,start_at,note) values ($1,'6',$2,'private')", [id,new Date(now).toISOString()]);
  assert.equal((await readGroup(db,"2")).sessions.length,0);
  await changeGroup(db,"6",now+5000,"leave",{id});
  assert.equal((await readGroup(db,"1")).sessions[0].end,now+5000);
  await join("6",4,second.invite);
  assert.equal((await readGroup(db,"6")).sessions.length,0);
  await changeGroup(db,"2",now,"leave",{id:second.id});
  assert.equal(await group("6"), null);
  await assert.rejects(changeGroup(db,"1",startOfDay("2027-01-03"),"join",{token:invite,color:1}));
  assert.equal((await group("1")).id, id);
  await changeGroup(db,"1",startOfDay("2027-01-03"),"create",opts);
  assert.notEqual((await group("1")).id, id);
  assert.equal((await readGroup(db,"7")).sessions[0].note,"private");
});
