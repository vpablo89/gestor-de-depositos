import { assertSameOriginMutation } from "@/lib/csrf";
import { requireSessionUser } from "@/lib/auth";
import { canManageUsers, isAppRole } from "@/lib/roles";
import { listRoles, upsertRole } from "@/lib/warehouse";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;

  const roles = await listRoles();
  return Response.json(roles, {
    headers: { "cache-control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  if (!canManageUsers(session.user.role)) {
    return Response.json({ error: "Sin permiso para gestionar roles" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const role = String(body.role ?? "");
  if (!isAppRole(role)) {
    return Response.json({ error: "Rol inválido" }, { status: 400 });
  }

  await upsertRole({
    identity_sub: String(body.identity_sub ?? "").trim(),
    display_name: String(body.display_name ?? "").trim(),
    role,
  });
  return Response.json({ ok: true });
}
