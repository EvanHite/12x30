// Signed session tokens: base64url(json).base64url(hmac). Used by route handlers and the proxy.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "x30_session";
export const SESSION_MAX_AGE_S = 60 * 24 * 3600;

export interface TokenPayload {
  /** user id */
  u: string;
  /** session version, bumped on password change to sign out other devices */
  v: number;
  /** issued at, epoch ms */
  iat: number;
}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (32+ chars)");
  }
  return "dev-only-secret-dev-only-secret-dev-only";
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function signToken(u: string, v: number): string {
  const body = Buffer.from(JSON.stringify({ u, v, iat: Date.now() } satisfies TokenPayload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined | null): TokenPayload | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = Buffer.from(sign(body), "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (typeof payload.u !== "string" || typeof payload.v !== "number" || typeof payload.iat !== "number") return null;
    if (Date.now() - payload.iat > SESSION_MAX_AGE_S * 1000) return null;
    return payload;
  } catch {
    return null;
  }
}
