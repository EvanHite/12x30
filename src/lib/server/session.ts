import "server-only";
import { cookies } from "next/headers";
import type { StatePayload } from "../types";
import { currentTime } from "./clock";
import { readGroup } from "./challenges";
import { getDb } from "./db";
import { findUser, type UserRow } from "./data";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, signToken, verifyToken } from "./token";

export async function currentUser(): Promise<UserRow | null> {
  const jar = await cookies();
  const payload = verifyToken(jar.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const user = await findUser(payload.u);
  if (!user || user.session_version !== payload.v) return null;
  return user;
}

export async function setSessionCookie(user: Pick<UserRow, "id" | "session_version">) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signToken(user.id, user.session_version), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function statePayload(user: UserRow): Promise<StatePayload> {
  const group = await readGroup(await getDb(), user.id);
  return {
    now: currentTime(),
    me: user.id,
    name: user.name,
    ...group,
    build: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_URL ?? "dev",
  };
}
