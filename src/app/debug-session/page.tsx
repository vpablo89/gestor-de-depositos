import { cookies, headers } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session-cookie";

export default async function DebugSessionPage() {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const user = await getSessionUser();
  const payload = {
    cookiePresent: Boolean(cookieStore.get(SESSION_COOKIE)?.value),
    headerCookiePresent: Boolean(headerStore.get("cookie")?.includes(SESSION_COOKIE)),
    proxyUidPresent: Boolean(headerStore.get("x-deposito-uid")),
    verified: user.verified,
    name: user.name,
    sub: user.sub,
  };
  return (
    <pre id="debug-session">{JSON.stringify(payload)}</pre>
  );
}
