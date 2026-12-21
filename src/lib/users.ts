import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { isAppRole } from "@/lib/roles";
import type { AppUser } from "@/lib/types";

export type { AppUser };

const BOOTSTRAP_ADMIN_EMAIL = (
  process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() || "verapablodaniel.1989@gmail.com"
).toLowerCase();
const BOOTSTRAP_ADMIN_PASSWORD =
  process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim() || "123456";
const BOOTSTRAP_ADMIN_NAME =
  process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Pablo Vera";

let authReady: Promise<void> | null = null;

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return String(value ?? "");
}

function mapUser(row: {
  id: string;
  email: string;
  display_name: string;
  role: string;
  created_at: unknown;
}): AppUser | null {
  if (!isAppRole(row.role)) return null;
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    role: row.role,
    created_at: asIso(row.created_at),
  };
}

async function syncRole(user: AppUser): Promise<void> {
  await sql(
    `insert into app_roles (identity_sub, display_name, role)
     values ($1, $2, $3)
     on conflict (identity_sub) do update
       set display_name = excluded.display_name,
           role = excluded.role,
           updated_at = now()`,
    [user.id, user.display_name, user.role],
  );
}

export function ensureAuthReady(): Promise<void> {
  authReady ??= (async () => {
    await sql(`
      create table if not exists app_users (
        id text primary key,
        email text not null unique,
        password_hash text not null,
        display_name text not null default '',
        role text not null check (role in ('administrador', 'propietario', 'responsable', 'operario', 'lectura')),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )
    `);
    await sql(
      "create index if not exists idx_app_users_email on app_users (email)",
    );
    await bootstrapAdmin();
  })().catch((error: unknown) => {
    authReady = null;
    throw error;
  });
  return authReady;
}

async function bootstrapAdmin(): Promise<void> {
  const existing = await sql<{ id: string }>(
    "select id from app_users where email = $1",
    [BOOTSTRAP_ADMIN_EMAIL],
  );
  if (existing[0]) {
    const current = await lookupUserById(existing[0].id);
    if (current) await syncRole(current);
    return;
  }

  const user: AppUser = {
    id: `user-${randomUUID()}`,
    email: BOOTSTRAP_ADMIN_EMAIL,
    display_name: BOOTSTRAP_ADMIN_NAME,
    role: "administrador",
    created_at: new Date().toISOString(),
  };
  await sql(
    `insert into app_users (id, email, password_hash, display_name, role)
     values ($1, $2, $3, $4, $5)`,
    [
      user.id,
      user.email,
      await hashPassword(BOOTSTRAP_ADMIN_PASSWORD),
      user.display_name,
      user.role,
    ],
  );
  await syncRole(user);
}

async function lookupUserById(id: string): Promise<AppUser | null> {
  const rows = await sql<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    created_at: unknown;
  }>("select id, email, display_name, role, created_at from app_users where id = $1", [
    id,
  ]);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserById(id: string): Promise<AppUser | null> {
  await ensureAuthReady();
  return lookupUserById(id);
}

export async function findUserByEmail(email: string): Promise<
  | (AppUser & { password_hash: string })
  | null
> {
  await ensureAuthReady();
  const rows = await sql<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    created_at: unknown;
    password_hash: string;
  }>(
    "select id, email, display_name, role, created_at, password_hash from app_users where email = $1",
    [email.trim().toLowerCase()],
  );
  const mapped = rows[0] ? mapUser(rows[0]) : null;
  if (!mapped || !rows[0]) return null;
  return { ...mapped, password_hash: rows[0].password_hash };
}

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AppUser | null> {
  const user = await findUserByEmail(email);
  if (!user) return null;
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) return null;
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    role: user.role,
    created_at: user.created_at,
  };
}

export async function listUsers(): Promise<AppUser[]> {
  await ensureAuthReady();
  const rows = await sql<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    created_at: unknown;
  }>(
    "select id, email, display_name, role, created_at from app_users order by display_name, email",
  );
  return rows.map(mapUser).filter((row): row is AppUser => row !== null);
}

export async function createUser(input: {
  email: string;
  password: string;
  display_name: string;
  role: string;
}): Promise<AppUser> {
  await ensureAuthReady();
  const email = input.email.trim().toLowerCase();
  const displayName = input.display_name.trim();
  const password = input.password;
  if (!email || !email.includes("@")) {
    throw new Error("Ingresá un email válido");
  }
  if (displayName.length < 2) {
    throw new Error("El nombre tiene que tener al menos 2 caracteres");
  }
  if (password.length < 6) {
    throw new Error("La contraseña tiene que tener al menos 6 caracteres");
  }
  if (!isAppRole(input.role)) {
    throw new Error("Rol inválido");
  }
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error("Ya existe un usuario con ese email");
  }

  const user: AppUser = {
    id: `user-${randomUUID()}`,
    email,
    display_name: displayName,
    role: input.role,
    created_at: new Date().toISOString(),
  };
  await sql(
    `insert into app_users (id, email, password_hash, display_name, role)
     values ($1, $2, $3, $4, $5)`,
    [user.id, user.email, await hashPassword(password), user.display_name, user.role],
  );
  await syncRole(user);
  return user;
}

export async function updateUser(input: {
  id: string;
  display_name?: string;
  role?: string;
  password?: string;
}): Promise<AppUser> {
  await ensureAuthReady();
  const current = await findUserById(input.id);
  if (!current) {
    throw new Error("Usuario no encontrado");
  }

  const displayName = input.display_name?.trim() || current.display_name;
  const role = input.role ?? current.role;
  if (!isAppRole(role)) {
    throw new Error("Rol inválido");
  }
  if (displayName.length < 2) {
    throw new Error("El nombre tiene que tener al menos 2 caracteres");
  }

  if (current.role === "administrador" && role !== "administrador") {
    const admins = await sql<{ id: string }>(
      "select id from app_users where role = 'administrador'",
    );
    if (admins.length <= 1) {
      throw new Error("Tiene que quedar al menos un administrador");
    }
  }

  if (input.password != null && input.password !== "") {
    if (input.password.length < 6) {
      throw new Error("La contraseña tiene que tener al menos 6 caracteres");
    }
    await sql(
      `update app_users
       set display_name = $2, role = $3, password_hash = $4, updated_at = now()
       where id = $1`,
      [current.id, displayName, role, await hashPassword(input.password)],
    );
  } else {
    await sql(
      `update app_users
       set display_name = $2, role = $3, updated_at = now()
       where id = $1`,
      [current.id, displayName, role],
    );
  }

  const updated = await lookupUserById(current.id);
  if (!updated) {
    throw new Error("Usuario no encontrado");
  }
  await syncRole(updated);
  return updated;
}
