import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS, isAppRole } from "@/lib/roles";
import {
  listMovementPage,
  listMovements,
  listRoles,
  registerInternalMovement,
  registerMovement,
} from "@/lib/warehouse";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.has("page")) {
    const type = params.get("type");
    const movementType =
      type === "entrada" || type === "salida" || type === "interno"
        ? type
        : "todos";
    const page = Number(params.get("page") ?? "1");
    const result = await listMovementPage({
      type: movementType,
      page: Number.isFinite(page) ? page : 1,
      pageSize: 15,
    });
    return Response.json(result, {
      headers: { "cache-control": "private, no-store" },
    });
  }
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
  if (body.movement_type === "interno") {
    let personName = String(body.person_name ?? "").trim() || user.name;
    let personRole = String(body.person_role ?? "").trim() || ROLE_LABELS[user.role];
    try {
      await registerInternalMovement({
        product_id: String(body.product_id ?? ""),
        quantity: Number(body.quantity ?? 0),
        person_name: personName,
        person_role: personRole,
        from_location_id: String(body.from_location_id ?? ""),
        to_location_id: String(body.to_location_id ?? ""),
      });
      return Response.json({ ok: true }, { status: 201 });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Error al registrar" },
        { status: 400 },
      );
    }
  }

  const movementType = body.movement_type === "salida" ? "salida" : "entrada";

  let personName = String(body.person_name ?? "").trim();
  let personRole = String(body.person_role ?? "").trim();

  if (!personName) {
    personName = user.name;
    personRole = ROLE_LABELS[user.role];
  } else if (!personRole) {
    const roles = await listRoles();
    const match = roles.find(
      (row) =>
        row.display_name === personName || row.identity_sub === String(body.person_sub ?? ""),
    );
    personRole = match && isAppRole(match.role)
      ? ROLE_LABELS[match.role]
      : ROLE_LABELS[user.role];
  }

  const inboundKind =
    movementType === "entrada" ? String(body.inbound_kind ?? "otro") : null;
  const outboundKind =
    movementType === "salida" ? String(body.outbound_kind ?? "") : null;

  if (movementType === "salida" && !outboundKind) {
    return Response.json(
      { error: "Seleccione el destino de la salida" },
      { status: 400 },
    );
  }

  if (movementType === "entrada" && inboundKind === "proveedor") {
    if (!String(body.remito_numero ?? "").trim()) {
      return Response.json(
        { error: "Ingrese el número de remito del proveedor" },
        { status: 400 },
      );
    }
  }

  if (movementType === "salida" && outboundKind === "cliente") {
    if (!String(body.cliente_nombre ?? "").trim()) {
      return Response.json(
        { error: "Ingrese el nombre del cliente" },
        { status: 400 },
      );
    }
  }

  const detailParts: string[] = [];
  if (movementType === "entrada") {
    if (inboundKind === "proveedor") {
      detailParts.push(
        `Remito ${String(body.remito_numero ?? "").trim()}`,
        body.remito_fecha ? `fecha ${String(body.remito_fecha)}` : "",
        String(body.remito_detalle ?? "").trim(),
      );
    } else {
      detailParts.push(String(body.movimiento_comentario ?? "").trim());
    }
  } else {
    const labels: Record<string, string> = {
      ferreteria: "Stock ferretería",
      cliente: `Cliente: ${String(body.cliente_nombre ?? "").trim()}`,
      sucursal: "Envío a otra sucursal",
      consumo_interno: "Consumo interno",
    };
    detailParts.push(labels[outboundKind ?? ""] ?? outboundKind ?? "");
    detailParts.push(String(body.movimiento_comentario ?? "").trim());
  }

  try {
    await registerMovement({
      movement_type: movementType,
      product_id: String(body.product_id ?? ""),
      quantity: Number(body.quantity ?? 0),
      person_name: personName,
      person_role: personRole,
      notes: detailParts.filter(Boolean).join(" · "),
      location_label: String(body.location_label ?? "").trim(),
      location_id: String(body.location_id ?? "").trim() || null,
      inbound_kind: movementType === "entrada" ? inboundKind : null,
      remito_fecha:
        movementType === "entrada" && inboundKind === "proveedor"
          ? String(body.remito_fecha ?? "") || null
          : null,
      remito_numero:
        movementType === "entrada" && inboundKind === "proveedor"
          ? String(body.remito_numero ?? "").trim()
          : null,
      remito_detalle:
        movementType === "entrada" && inboundKind === "proveedor"
          ? String(body.remito_detalle ?? "").trim()
          : null,
      outbound_kind: movementType === "salida" ? outboundKind : null,
      cliente_nombre:
        movementType === "salida" && outboundKind === "cliente"
          ? String(body.cliente_nombre ?? "").trim()
          : null,
      movimiento_comentario: String(body.movimiento_comentario ?? "").trim() || null,
    });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al registrar" },
      { status: 400 },
    );
  }
}
