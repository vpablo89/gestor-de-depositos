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

async function hasRealAdmin(): Promise<boolean> {
  const rows = await sql<{ identity_sub: string }>(
    `select identity_sub from app_roles
     where role in ('administrador', 'propietario')
       and identity_sub <> 'dev-user'
     limit 1`,
  );
  return rows.length > 0;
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

  // API keys are not warehouse operators.
  if (identity.kind === "key") {
    return {
      sub: identity.sub,
      name: "Servicio",
      email: "",
      role: "lectura",
      verified: true,
      simulated: identity.simulated,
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

  // Verified Cursor team admins manage the warehouse as administrador.
  if (
    identity.appVisibility === "team" &&
    identity.teamRole === "admin" &&
    role !== "administrador" &&
    role !== "propietario"
  ) {
    role = "administrador";
    await upsertRole(identity.sub, displayName, role);
  } else if (identity.simulated && (role === "lectura" || !rows[0])) {
    // Local development only: simulated viewer is never used when CURSOR_APP_ID is set.
    role = "administrador";
    await upsertRole(identity.sub, displayName || "Usuario demo", role);
  } else if (
    identity.appVisibility === "private" &&
    (role === "lectura" || !rows[0]) &&
    !(await hasRealAdmin())
  ) {
    // Private app bootstrap: first signed-in person (stable verified sub) becomes admin.
    role = "administrador";
    await upsertRole(identity.sub, displayName, role);
  }

  const name = rows[0]?.display_name || displayName || ROLE_LABELS[role];

  return {
    sub: identity.sub,
    name: role === "administrador" ? displayName || name : name,
    email,
    role,
    verified: true,
    simulated: identity.simulated,
    readOnly: role === "lectura",
  };
}
