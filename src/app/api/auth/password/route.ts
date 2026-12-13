import { setPasswordHash } from "@/lib/server/data";
import { fail, json, withUser } from "@/lib/server/http";
import { hashPassword, verifyPassword } from "@/lib/server/password";
import { setSessionCookie } from "@/lib/server/session";

export async function POST(req: Request) {
  return withUser(req, async (user, body) => {
    const { current, next } = body;
    if (typeof current !== "string" || typeof next !== "string") return fail("Fill in both fields", 400);
    if (!(await verifyPassword(current, user.password_hash))) return fail("Current password is wrong", 400);
    if (next.length < 8) return fail("Use at least 8 characters", 400);
    const version = await setPasswordHash(user.id, await hashPassword(next));
    await setSessionCookie({ id: user.id, session_version: version });
    return json({ ok: true });
  });
}
