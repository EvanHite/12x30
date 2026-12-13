// Run against a dedicated 12×30 database. New accounts sign up in the app.
import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { neonDb } from "../src/lib/server/neon";
import { hashPassword } from "../src/lib/server/password";
import { schema } from "../src/lib/server/schema";

const args = process.argv.slice(2);
function opt(name: string): string | undefined {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return undefined;
  const a = args[i];
  const v = a.includes("=") ? a.slice(a.indexOf("=") + 1) : args[i + 1];
  if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value`);
  return v;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (args.includes("--wipe-sessions")) throw new Error("Bulk session deletion is disabled for shared databases");
  const db = neonDb(url);
  const start = process.env.X30_LEGACY_START || process.env.NEXT_PUBLIC_CHALLENGE_START;
  if (!start) {
    const [old] = await db.query("select to_regclass('public.users') is not null as present");
    if (old.present) throw new Error("Set X30_LEGACY_START to the original challenge start date");
  }
  await db.batch(schema(start, process.env.X30_LEGACY_FIRST));
  console.log("Schema ready");

  const reset = opt("reset-password");
  if (!reset) return;
  const file = opt("logins");
  if (!file) throw new Error("A reset requires --logins=LOGINS.local.txt");
  const [user] = await db.query<{ id: string }>("select id from x30_accounts where lower(id)=lower($1)", [reset]);
  if (!user) throw new Error("Unknown account");
  const password = randomBytes(18).toString("base64url");
  const hash = await hashPassword(password);
  appendFileSync(file, `username: ${user.id} password: ${password}\n`, { mode: 0o600 });
  await db.query(
    "update x30_accounts set password_hash=$2, session_version=session_version+1 where id=$1",
    [user.id, hash],
  );
  console.log("Password reset. Store the new password securely and remove the local file.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Database setup failed");
  process.exitCode = 1;
});
