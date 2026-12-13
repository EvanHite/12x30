import { fail, withUser } from "@/lib/server/http";

// Time only comes from clocking in and out; manual adds are off.
export async function POST(req: Request) {
  return withUser(req, async () => fail("Time is only added by clocking in", 403));
}
