import { assertSameOriginMutation } from "@/lib/csrf";
import { requireSessionUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/roles";
import { createUser, listUsers, updateUser } from "@/lib/users";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  if (!canManageUsers(session.user.role)) {
    return Response.json({ error: "Sin permiso para gestionar usuarios" }, { status: 403 });
  }

  const users = await listUsers();
  return Response.json(users, {
    headers: { "cache-control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  if (!canManageUsers(session.user.role)) {
    return Response.json({ error: "Sin permiso para crear usuarios" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  try {
    const user = await createUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
      display_name: String(body.display_name ?? ""),
      role: String(body.role ?? ""),
    });
    return Response.json(user, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "No se pudo crear el usuario" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  if (!canManageUsers(session.user.role)) {
    return Response.json({ error: "Sin permiso para editar usuarios" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  try {
    const user = await updateUser({
      id: String(body.id ?? ""),
      display_name:
        body.display_name == null ? undefined : String(body.display_name),
      role: body.role == null ? undefined : String(body.role),
      password: body.password == null ? undefined : String(body.password),
    });
    return Response.json(user);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "No se pudo actualizar el usuario" },
      { status: 400 },
    );
  }
}
