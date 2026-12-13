import { currentTime } from "@/lib/server/clock";
import { writeSession } from "@/lib/server/data";
import { fail, respondWithState, withUser } from "@/lib/server/http";

export async function POST(req: Request) {
  return withUser(req, async (user, body) => {
    const action = body.action;
    if (action !== "in" && action !== "out") return fail("Unknown action", 400);
    const ok = await writeSession(user.id, body.challengeId, currentTime(), { kind: action });
    return ok ? respondWithState(user) : respondWithState(user, 409, "Clock changed. Check your timer.");
  });
}
