import { findUserByLogin } from "@/lib/server/data";
import { fail, json, readBody, sameOrigin } from "@/lib/server/http";
import { verifyPassword } from "@/lib/server/password";
import { setSessionCookie } from "@/lib/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin", 403);
  const { login, password } = await readBody(req);
  if (typeof login !== "string" || typeof password !== "string" || !login || !password) {
    return fail("Wrong password", 401);
  }
  const user = await findUserByLogin(login);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return fail("Wrong password", 401);
  }
  await setSessionCookie(user);
  return json({ ok: true });
}
