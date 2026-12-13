import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "@/lib/server/token";

// Fast redirect between the login page and the app. The API does the real check.
export function proxy(req: NextRequest) {
  const signedIn = verifyToken(req.cookies.get(SESSION_COOKIE)?.value) !== null;
  const onLogin = req.nextUrl.pathname === "/login";
  if (onLogin === signedIn) {
    const target = req.nextUrl.clone();
    target.pathname = signedIn ? "/" : "/login";
    return NextResponse.redirect(target);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login"],
};
