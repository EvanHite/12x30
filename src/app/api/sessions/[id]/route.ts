import { currentTime } from "@/lib/server/clock";
import { writeSession } from "@/lib/server/data";
import { fail, isTime, readNote, respondWithState, withUser } from "@/lib/server/http";

const SKEW_MS = 60_000;

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  const id = parseId((await ctx.params).id);
  return withUser(req, async (user, body) => {
    if (id === null) return fail("Session not found", 404);
    const { start, end } = body;
    const note = readNote(body.note);
    if (note === "bad") return fail("Keep the note under 2,000 characters", 400);
    // Only a note: leave the times alone.
    if (start === undefined && end === undefined && note !== undefined) {
      if (!(await writeSession(user.id, body.challengeId, currentTime(), { kind: "note", id, note: note.note }))) return respondWithState(user, 404, "Session not found");
      return respondWithState(user);
    }
    if (!isTime(start) || !(end === null || isTime(end))) return fail("Pick a start and an end", 400);
    const now = currentTime();
    if (start > now + SKEW_MS) return fail("Start can't be in the future", 400);
    if (end !== null) {
      if (end <= start) return fail("End must be after start", 400);
      if (end > now + SKEW_MS) return fail("End can't be in the future", 400);
    }
    const ok = await writeSession(user.id, body.challengeId, now, {
      kind: "edit", id, start: Math.min(start, now),
      end: end === null ? null : Math.min(end, now), note: note?.note,
    });
    if (!ok) return respondWithState(user, 409, "Check the challenge dates and overlapping sessions");
    return respondWithState(user);
  });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  const id = parseId((await ctx.params).id);
  return withUser(req, async (user, body) => {
    if (id === null) return fail("Session not found", 404);
    if (!(await writeSession(user.id, body.challengeId, currentTime(), { kind: "delete", id }))) return respondWithState(user, 404, "Session not found");
    return respondWithState(user);
  });
}
