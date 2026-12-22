import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session-cookie";

const NO_STORE = "private, no-store, max-age=0, must-revalidate";

function withNoStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

function requestHeadersWithSession(request: NextRequest, uid?: string): Headers {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-deposito-uid");

  const cookieHeader = request.cookies
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
  if (cookieHeader) {
    requestHeaders.set("cookie", cookieHeader);
  }

  if (uid) {
    requestHeaders.set("x-deposito-uid", uid);
  }

  return requestHeaders;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login" || pathname === "/debug-session") {
    return withNoStore(
      NextResponse.next({
        request: {
          headers: requestHeadersWithSession(request, session?.uid),
        },
      }),
    );
  }

  if (!session) {
    return withNoStore(NextResponse.redirect(new URL("/login", request.url)));
  }

  return withNoStore(
    NextResponse.next({
      request: { headers: requestHeadersWithSession(request, session.uid) },
    }),
  );
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
