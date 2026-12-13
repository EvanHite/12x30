// Production database setup. Reads DATABASE_URL from the environment.
//   node --env-file=<file with DATABASE_URL> --import tsx scripts/setup-db.ts --logins=LOGINS.local.txt
// Options:
//   --logins=<file>          where new passwords are written (never printed)
//   --reset-password=<id>    give that user a fresh password (signs them out everywhere; needs --logins)
//   --wipe-sessions          delete every work session (keeps users)
import { randomInt } from "node:crypto";
import { appendFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { hashPassword } from "../src/lib/server/password";
import { SCHEMA_STATEMENTS, USERS } from "../src/lib/server/schema";

const WORDS = (
  "amber anchor apple arrow atlas badge bamboo banjo basil beacon birch bison blaze bloom bolt breeze " +
  "brick bridge cabin cactus candle canyon cargo cedar chalk cherry cider cinder clover cobalt comet copper " +
  "coral cosmos cotton crane crater cricket crystal delta denim desert dune eagle echo ember falcon fern " +
  "fiesta flint forest fossil galaxy garnet geyser glacier granite gravel harbor hazel helium heron hickory honey " +
  "horizon island ivory jasper jungle kayak kernel koala lagoon lantern lava lemon lilac lotus lunar magnet " +
  "mango maple marble meadow meteor mint mocha nectar nickel nova oasis ocean olive onyx orbit otter " +
  "panda pebble pepper pilot pine planet plaza polar prism pulse quartz radar raven reef ridge river " +
  "rocket saddle sage salmon satin sierra silver sonic spruce summit sunset tango tiger timber topaz tundra"
).split(" ");

function generatePassword(): string {
  const words = Array.from({ length: 4 }, () => WORDS[randomInt(WORDS.length)]);
  return `${words.join("-")}-${randomInt(10, 100)}`;
}

const args = process.argv.slice(2);
function opt(name: string): string | undefined {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return undefined;
  const a = args[i];
  const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : args[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value`);
  return v;
}
const flag = (name: string) => args.includes(`--${name}`);

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (new Set(WORDS).size !== 128) throw new Error(`word list has ${new Set(WORDS).size} unique words`);
  // Every check happens before the first write, so a password is never changed without being saved.
  const loginsFile = opt("logins");
  const resetId = opt("reset-password");
  const resetUser = resetId === undefined ? null : USERS.find((u) => u.id === resetId);
  if (resetId !== undefined && !resetUser) throw new Error(`unknown user ${resetId}`);
  // Fails now (bad folder, locked file) rather than after a password has changed.
  if (loginsFile) appendFileSync(loginsFile, "");
  const sql = neon(url);

  for (const stmt of SCHEMA_STATEMENTS) await sql.query(stmt);
  console.log("schema ok");

  const issued: string[] = [];
  // Each password is saved to the file before its hash goes in, so a failure never strands a login.
  const save = (u: { id: string; name: string }, password: string) => {
    if (issued.length === 0) appendFileSync(loginsFile!, `12x30 logins issued ${new Date().toISOString().slice(0, 16)}Z\n`);
    appendFileSync(loginsFile!, `${u.name.padEnd(6)} username: ${u.id.padEnd(6)} password: ${password}\n`);
    issued.push(u.id);
  };

  const existing = new Set((await sql.query("select id from users")).map((r) => r.id as string));
  if (!loginsFile && (resetUser || USERS.some((u) => !existing.has(u.id)))) {
    throw new Error("pass --logins=<file> so new passwords are saved somewhere");
  }
  for (const u of USERS) {
    if (existing.has(u.id)) continue;
    const password = generatePassword();
    save(u, password);
    await sql.query("insert into users (id, name, password_hash) values ($1, $2, $3)", [
      u.id,
      u.name,
      await hashPassword(password),
    ]);
  }

  if (resetUser) {
    const password = generatePassword();
    save(resetUser, password);
    await sql.query(
      "update users set password_hash = $2, session_version = session_version + 1 where id = $1",
      [resetUser.id, await hashPassword(password)],
    );
  }

  if (issued.length > 0) {
    appendFileSync(loginsFile!, "\n");
    console.log(`issued passwords for ${issued.join(", ")} -> ${loginsFile}`);
  }

  if (flag("wipe-sessions")) {
    const rows = await sql.query("delete from work_sessions returning id");
    console.log(`wiped ${rows.length} sessions`);
  }

  const users = await sql.query("select id from users order by id");
  const count = await sql.query("select count(*)::int as n from work_sessions");
  console.log(`users: ${users.map((r) => r.id).join(", ")} | sessions: ${count[0].n}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
