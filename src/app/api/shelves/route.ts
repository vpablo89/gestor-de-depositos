import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser, requireSessionUser } from "@/lib/auth";
import { canManageShelves } from "@/lib/roles";
import { listShelves, updateShelf } from "@/lib/warehouse";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const shelves = await listShelves();
  return Response.json(shelves, {
    headers: { "cache-control": "private, no-store" },
  });
}

export async function PATCH(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const user = await getSessionUser(request);
  if (!canManageShelves(user.role)) {
    return Response.json(
      { error: "Solo responsable, propietario o administrador pueden editar estanterías" },
      { status: 403 },
    );
  }

  const body = (await request.json()) as Record<string, unknown>;
  try {
    await updateShelf({
      id: String(body.id ?? ""),
      name: String(body.name ?? "").trim(),
      width_cm: Number(body.width_cm ?? 0),
      height_cm:
        body.height_cm === "" || body.height_cm == null
          ? null
          : Number(body.height_cm),
      length_cm:
        body.length_cm === "" || body.length_cm == null
          ? null
          : Number(body.length_cm),
      levels: Math.max(1, Number(body.levels ?? 1)),
    });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al actualizar" },
      { status: 400 },
    );
  }
}
