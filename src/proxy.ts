import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "@/lib/server/token";

// Fast redirect between the login page and the app. The API does the real check.
export function proxy(req: NextRequest) {
  const signedIn = verifyToken(req.cookies.get(SESSION_COOKIE)?.value) !== null;
  const onLogin = req.nextUrl.pathname === "/login";
  if (onLogin && signedIn) return NextResponse.redirect(new URL("/", req.url));
  if (!onLogin && !signedIn) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login"],
};
