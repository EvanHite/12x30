import "server-only";
import type { StatePayload } from "../types";
import { clearSessionCookie, currentUser, statePayload } from "./session";
import type { UserRow } from "./data";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status: number, state?: StatePayload): Response {
  return json(state ? { error: message, state } : { error: message }, status);
}

/** Cookies are SameSite=Lax already; this also refuses cross-site writes outright. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const data = await req.json();
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

type Handler = (user: UserRow, body: Record<string, unknown>) => Promise<Response>;

/** Signed-in write: same-origin check, user lookup, JSON body. */
export async function withUser(req: Request, handler: Handler): Promise<Response> {
  if (!sameOrigin(req)) return fail("Bad origin", 403);
  const user = await currentUser();
  if (!user) {
    await clearSessionCookie();
    return fail("Signed out", 401);
  }
  return handler(user, await readBody(req));
}

export async function respondWithState(user: UserRow, status = 200, error?: string): Promise<Response> {
  const state = await statePayload(user);
  return error ? fail(error, status, state) : json(state, status);
}

export const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export const NOTE_MAX = 2000;

/** A session note from a request body: undefined when not sent, "bad" when unusable, null to clear. */
export function readNote(v: unknown): { note: string | null } | "bad" | undefined {
  if (v === undefined) return undefined;
  if (v !== null && typeof v !== "string") return "bad";
  const note = (v ?? "").trim();
  return note.length > NOTE_MAX ? "bad" : { note: note || null };
}
