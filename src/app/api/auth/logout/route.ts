import { fail, json, sameOrigin } from "@/lib/server/http";
import { clearSessionCookie } from "@/lib/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Bad origin", 403);
  await clearSessionCookie();
  return json({ ok: true });
}
