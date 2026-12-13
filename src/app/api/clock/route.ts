import { currentTime } from "@/lib/server/clock";
import { clockIn, clockOut } from "@/lib/server/data";
import { fail, respondWithState, withUser } from "@/lib/server/http";

export async function POST(req: Request) {
  return withUser(req, async (user, body) => {
    const now = currentTime();
    if (body.action === "in") {
      const ok = await clockIn(user.id, now);
      return ok ? respondWithState(user) : respondWithState(user, 409, "Already clocked in");
    }
    if (body.action === "out") {
      const ok = await clockOut(user.id, now);
      return ok ? respondWithState(user) : respondWithState(user, 409, "Not clocked in");
    }
    return fail("Unknown action", 400);
  });
}
