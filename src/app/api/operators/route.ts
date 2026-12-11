import { getSessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { listRoles } from "@/lib/warehouse";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!canWrite(user.role)) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const roles = await listRoles();
  const operators = roles
    .filter((row) => row.role !== "lectura")
    .map((row) => ({
      identity_sub: row.identity_sub,
      display_name: row.display_name || ROLE_LABELS[row.role as keyof typeof ROLE_LABELS] || row.role,
      role: row.role,
      role_label: ROLE_LABELS[row.role as keyof typeof ROLE_LABELS] || row.role,
    }));

  if (
    user.sub &&
    !operators.some((op) => op.identity_sub === user.sub) &&
    canWrite(user.role)
  ) {
    operators.unshift({
      identity_sub: user.sub,
      display_name: user.name,
      role: user.role,
      role_label: ROLE_LABELS[user.role],
    });
  }

  return Response.json(operators, {
    headers: { "cache-control": "private, no-store" },
  });
}
