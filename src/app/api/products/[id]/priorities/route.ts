import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser } from "@/lib/auth";
import { canWrite } from "@/lib/roles";
import { setPickupPriorities } from "@/lib/warehouse";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const user = await getSessionUser(request);
  if (!canWrite(user.role)) {
    return Response.json({ error: "Sin permiso de escritura" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    priorities?: Array<{ locationId?: string; priority?: number }>;
  };
  const priorities = Array.isArray(body.priorities) ? body.priorities : [];

  try {
    const positions = await setPickupPriorities(
      id,
      priorities.map((item) => ({
        locationId: String(item.locationId ?? ""),
        priority: Number(item.priority),
      })),
    );
    return Response.json(positions);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "No se pudo guardar" },
      { status: 400 },
    );
  }
}
