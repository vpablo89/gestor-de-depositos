import { headers } from "next/headers";
import { getIdentity } from "../../cursor/identity";
import { sql } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import { isAppRole, ROLE_LABELS } from "@/lib/roles";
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

export async function getSessionUser(
  request?: Request,
): Promise<SessionUser> {
  await ensureSeeded();

  const identity = request
    ? await getIdentity(request)
    : await getIdentity(await headers());

  if (!identity.verified) {
    return {
      sub: null,
      name: "Visitante",
      email: "",
      role: "lectura",
      verified: false,
      simulated: false,
      readOnly: true,
    };
  }

  const rows = await sql<{ role: string; display_name: string }>(
    "select role, display_name from app_roles where identity_sub = $1",
    [identity.sub],
  );

  let role: AppRole = "lectura";
  if (rows[0] && isAppRole(rows[0].role)) {
    role = rows[0].role;
  } else if ("simulated" in identity && identity.simulated) {
    role = "administrador";
    await sql(
      `insert into app_roles (identity_sub, display_name, role)
       values ($1, $2, $3)
       on conflict (identity_sub) do update
         set display_name = excluded.display_name,
             role = excluded.role,
             updated_at = now()`,
      [identity.sub, identity.name || "Usuario demo", "administrador"],
    );
  }

  const name =
    rows[0]?.display_name ||
    identity.name ||
    identity.email ||
    ROLE_LABELS[role];

  return {
    sub: identity.sub,
    name,
    email: identity.email || "",
    role,
    verified: true,
    simulated: "simulated" in identity ? Boolean(identity.simulated) : false,
    readOnly: role === "lectura",
  };
}
