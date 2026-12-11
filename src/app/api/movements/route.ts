import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { listMovements, registerMovement } from "@/lib/warehouse";

export async function GET() {
  const movements = await listMovements(150);
  return Response.json(movements, {
    headers: { "cache-control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const user = await getSessionUser(request);
  if (!canWrite(user.role)) {
    return Response.json({ error: "Sin permiso de escritura" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  try {
    await registerMovement({
      movement_type: body.movement_type === "salida" ? "salida" : "entrada",
      product_id: String(body.product_id ?? ""),
      quantity: Number(body.quantity ?? 0),
      person_name: String(body.person_name ?? user.name).trim() || user.name,
      person_role: String(body.person_role ?? ROLE_LABELS[user.role]),
      notes: String(body.notes ?? "").trim(),
      location_label: String(body.location_label ?? "").trim(),
    });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al registrar" },
      { status: 400 },
    );
  }
}
