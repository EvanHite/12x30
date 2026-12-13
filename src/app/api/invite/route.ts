import { preview } from "@/lib/server/challenges";
import { getDb } from "@/lib/server/db";
import { fail, json } from "@/lib/server/http";
import { currentUser } from "@/lib/server/session";

export async function GET(req: Request) {
  if (!(await currentUser())) return fail("Signed out", 401);
  const invite = await preview(await getDb(), new URL(req.url).searchParams.get("token") ?? "");
  return invite ? json(invite) : fail("This invite has closed", 404);
}
