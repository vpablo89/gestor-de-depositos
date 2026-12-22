import { cookies, headers } from "next/headers";
import { ensureSeeded } from "@/lib/seed";
import {
  readCookie,
  readSessionToken,
  SESSION_COOKIE,
} from "@/lib/session-cookie";
import { ensureAuthReady, findUserById } from "@/lib/users";
import type { AppRole } from "@/lib/types";

export type SessionUser = {
  sub: string | null;
  name: string;
  email: string;
  role: AppRole;
  verified: boolean;
  simulated: boolean;
  readOnly: boolean;
};

const VISITOR: SessionUser = {
  sub: null,
  name: "Visitante",
  email: "",
  role: "lectura",
  verified: false,
  simulated: false,
  readOnly: true,
};

async function sessionTokenFromRequest(request?: Request): Promise<string | undefined> {
  if (request) {
    return readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  }
  const fromStore = (await cookies()).get(SESSION_COOKIE)?.value;
  if (fromStore) return fromStore;
  return readCookie((await headers()).get("cookie"), SESSION_COOKIE);
}

export async function getSessionUser(
  request?: Request,
): Promise<SessionUser> {
  await ensureSeeded();
  await ensureAuthReady();

  const payload = readSessionToken(await sessionTokenFromRequest(request));
  const headerUid = request ? null : (await headers()).get("x-deposito-uid");
  const uid = payload?.uid ?? headerUid;
  if (!uid) return VISITOR;

  const user = await findUserById(uid);
  if (user) {
    return {
      sub: user.id,
      name: user.display_name || user.email,
      email: user.email,
      role: user.role,
      verified: true,
      simulated: false,
      readOnly: user.role === "lectura",
    };
  }

  if (payload?.email && payload.role) {
    return {
      sub: payload.uid,
      name: payload.name || payload.email,
      email: payload.email,
      role: payload.role,
      verified: true,
      simulated: false,
      readOnly: payload.role === "lectura",
    };
  }

  return VISITOR;
}

export function unauthorizedResponse() {
  return Response.json({ error: "Tenés que iniciar sesión" }, { status: 401 });
}

export async function requireSessionUser(request: Request): Promise<
  | { user: SessionUser; error: null }
  | { user: SessionUser; error: Response }
> {
  const user = await getSessionUser(request);
  if (!user.verified) {
    return { user, error: unauthorizedResponse() };
  }
  return { user, error: null };
}
