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

function isPabloVera(name: string, email: string): boolean {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  const e = email.trim().toLowerCase();
  return (
    n === "pablo vera" ||
    n.includes("pablo vera") ||
    e.includes("pablo") && e.includes("vera") ||
    /^pablo[\s._-]*vera@/i.test(e)
  );
}

async function upsertRole(
  sub: string,
  displayName: string,
  role: AppRole,
): Promise<void> {
  await sql(
    `insert into app_roles (identity_sub, display_name, role)
     values ($1, $2, $3)
     on conflict (identity_sub) do update
       set display_name = excluded.display_name,
           role = excluded.role,
           updated_at = now()`,
    [sub, displayName, role],
  );
}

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

  const displayName = identity.name || identity.email || "Usuario";
  const email = identity.email || "";
  const rows = await sql<{ role: string; display_name: string }>(
    "select role, display_name from app_roles where identity_sub = $1",
    [identity.sub],
  );

  let role: AppRole = "lectura";
  if (rows[0] && isAppRole(rows[0].role)) {
    role = rows[0].role;
  }

  const simulated =
    "simulated" in identity ? Boolean(identity.simulated) : false;

  // Owner named Pablo Vera always gets administrador.
  if (isPabloVera(displayName, email)) {
    role = "administrador";
    await upsertRole(identity.sub, displayName, role);
  } else if (simulated && role === "lectura") {
    role = "administrador";
    await upsertRole(identity.sub, displayName || "Usuario demo", role);
  } else if (!rows[0]) {
    // Bootstrap: first real signed-in user becomes admin if none exist yet.
    const admins = await sql<{ identity_sub: string }>(
      `select identity_sub from app_roles
       where role in ('administrador', 'propietario')
         and identity_sub <> 'dev-user'
       limit 1`,
    );
    if (admins.length === 0) {
      role = "administrador";
      await upsertRole(identity.sub, displayName, role);
    }
  }

  const name = rows[0]?.display_name || displayName || ROLE_LABELS[role];

  return {
    sub: identity.sub,
    name: isPabloVera(displayName, email) ? displayName : name,
    email,
    role,
    verified: true,
    simulated,
    readOnly: role === "lectura",
  };
}
