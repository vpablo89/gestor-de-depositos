import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session-cookie";

const NO_STORE = "private, no-store, max-age=0, must-revalidate";

function withNoStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const loggedIn = session != null;

  if (pathname === "/login") {
    return withNoStore(NextResponse.next());
  }

  if (!loggedIn) {
    return withNoStore(NextResponse.redirect(new URL("/login", request.url)));
  }

  return withNoStore(NextResponse.next());
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
