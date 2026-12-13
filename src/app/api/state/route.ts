import { clearSessionCookie, currentUser, statePayload } from "@/lib/server/session";
import { fail, json } from "@/lib/server/http";

export async function GET() {
  const user = await currentUser();
  if (!user) {
    await clearSessionCookie();
    return fail("Signed out", 401);
  }
  return json(await statePayload(user));
}
