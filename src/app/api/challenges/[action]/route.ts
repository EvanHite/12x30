import { ChallengeError, changeGroup } from "@/lib/server/challenges";
import { currentTime } from "@/lib/server/clock";
import { getDb } from "@/lib/server/db";
import { fail, respondWithState, withUser } from "@/lib/server/http";

export async function POST(req: Request, ctx: RouteContext<"/api/challenges/[action]">) {
  return withUser(req, async (user, body) => {
    try {
      await changeGroup(await getDb(), user.id, currentTime(), (await ctx.params).action, body);
      return respondWithState(user);
    } catch (error) {
      if (error instanceof ChallengeError) return fail(error.message, error.status);
      throw error;
    }
  });
}
