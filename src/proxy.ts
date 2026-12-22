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
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-deposito-uid");

  if (pathname === "/login") {
    return withNoStore(
      NextResponse.next({
        request: { headers: requestHeaders },
      }),
    );
  }

  if (!session) {
    return withNoStore(NextResponse.redirect(new URL("/login", request.url)));
  }

  requestHeaders.set("x-deposito-uid", session.uid);
  return withNoStore(
    NextResponse.next({
      request: { headers: requestHeaders },
    }),
  );
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
