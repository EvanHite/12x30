import { createUser } from "@/lib/server/data";
import { fail, json, readBody, sameOrigin } from "@/lib/server/http";
import { hashPassword } from "@/lib/server/password";
import { setSessionCookie } from "@/lib/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin", 403);
  const { login, password } = await readBody(req);
  const name = typeof login === "string" ? login.trim() : "";
  if (!/^[a-zA-Z0-9_-]{2,24}$/.test(name)) return fail("Use 2–24 letters, numbers, underscores or hyphens", 400);
  if (typeof password !== "string" || password.length < 8 || password.length > 256)
    return fail("Use a password with 8–256 characters", 400);
  const user = await createUser(name, await hashPassword(password));
  if (!user) return fail("That username is taken", 409);
  await setSessionCookie(user);
  return json({ ok: true }, 201);
}
