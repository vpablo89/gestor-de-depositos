import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser, requireSessionUser } from "@/lib/auth";
import {
  isProductPresentation,
  presentationDetails,
  intakeStockQuantity,
} from "@/lib/presentation";
import { canViewReports, canWrite, ROLE_LABELS, isAppRole } from "@/lib/roles";
import {
  isOutboundKind,
  outboundDestinationLabel,
  validateWithdrawDestination,
} from "@/lib/outbound";
import {
  completeMovementRemito,
  getMovement,
  listMovementPage,
  listMovements,
  listRoles,
  moveEntireRack,
  registerInternalMovement,
  registerMovement,
  resolveProductForPackaging,
  updateProductPackaging,
} from "@/lib/warehouse";

function remitoNotes(body: Record<string, unknown>): string {
  return [
    String(body.proveedor_nombre ?? "").trim()
      ? `Proveedor ${String(body.proveedor_nombre ?? "").trim()}`
      : "",
    String(body.remito_numero ?? "").trim()
      ? `Remito ${String(body.remito_numero ?? "").trim()}`
      : "",
    body.remito_fecha ? `fecha ${String(body.remito_fecha)}` : "",
    String(body.remito_detalle ?? "").trim(),
  ]
    .filter(Boolean)
    .join(" · ");
}

async function applyPackaging(
  item: Record<string, unknown>,
  mode: "lock" | "variant" = "lock",
) {
  if (!isProductPresentation(item.presentation)) return;
  const packing = presentationDetails(
    item.presentation,
    item.content_unit,
    item.content_amount,
  );
  if (mode === "variant") {
    const product = await resolveProductForPackaging({
      product_id: String(item.product_id ?? ""),
      presentation: item.presentation,
      content_unit: packing.content_unit,
      content_amount: packing.content_amount,
    });
    item.product_id = product.id;
    return;
  }
  await updateProductPackaging({
    product_id: String(item.product_id ?? ""),
    presentation: item.presentation,
    content_unit: packing.content_unit,
    content_amount: packing.content_amount,
  });
}

function quantityFromItem(item: Record<string, unknown>): number {
  if (isProductPresentation(item.presentation)) {
    return intakeStockQuantity({
      presentation: item.presentation,
      contentAmount: item.content_amount,
      boxes: item.boxes,
      containers: item.containers ?? item.quantity,
    });
  }
  return Number(item.quantity ?? 0);
}

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const params = new URL(request.url).searchParams;
  if (params.has("page")) {
    if (!canViewReports(session.user.role)) {
      return Response.json(
        { error: "Solo administradores, propietarios o encargados pueden consultar los reportes" },
        { status: 403 },
      );
    }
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

export async function PATCH(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const user = await getSessionUser(request);
  if (!canWrite(user.role)) {
    return Response.json({ error: "Sin permiso de escritura" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  try {
    await completeMovementRemito({
      id: String(body.id ?? ""),
      proveedor_nombre: String(body.proveedor_nombre ?? ""),
      remito_fecha: String(body.remito_fecha ?? ""),
      remito_detalle: String(body.remito_detalle ?? ""),
      remito_numero: String(body.remito_numero ?? ""),
    });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al guardar el remito" },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  const user = await getSessionUser(request);
  if (!canWrite(user.role)) {
    return Response.json({ error: "Sin permiso de escritura" }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const personName = String(body.person_name ?? "").trim() || user.name;
  const personRole =
    String(body.person_role ?? "").trim() || ROLE_LABELS[user.role];

  if (body.movement_type === "interno") {
    try {
      if (body.move_all_rack) {
        await moveEntireRack({
          rack_id: String(body.rack_id ?? ""),
          to_location_id: String(body.to_location_id ?? ""),
          person_name: personName,
          person_role: personRole,
        });
        return Response.json({ ok: true }, { status: 201 });
      }
      const items = Array.isArray(body.items)
        ? (body.items as Record<string, unknown>[])
        : [body];
      for (const item of items) {
        await applyPackaging(item);
        await registerInternalMovement({
          product_id: String(item.product_id ?? body.product_id ?? ""),
          quantity: quantityFromItem({ ...body, ...item }),
          person_name: personName,
          person_role: personRole,
          from_location_id: String(
            item.from_location_id ?? body.from_location_id ?? "",
          ),
          to_location_id: String(item.to_location_id ?? body.to_location_id ?? ""),
        });
      }
      return Response.json({ ok: true }, { status: 201 });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Error al registrar" },
        { status: 400 },
      );
    }
  }

  if (body.movement_type === "devolucion") {
    try {
      const relatedId = String(body.related_movement_id ?? "").trim();
      const original = relatedId ? await getMovement(relatedId) : null;
      if (!original) {
        return Response.json(
          { error: "Elegí el movimiento a devolver" },
          { status: 400 },
        );
      }
      await applyPackaging({
        ...body,
        product_id: original.product_id,
      });
      const quantity = quantityFromItem({
        ...body,
        product_id: original.product_id,
      });
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return Response.json(
          { error: "La cantidad debe ser positiva" },
          { status: 400 },
        );
      }
      if (quantity > original.quantity) {
        return Response.json(
          { error: "La devolución no puede superar la cantidad del movimiento" },
          { status: 400 },
        );
      }
      const inbound = original.movement_type === "salida";
      const registered = await registerMovement({
        movement_type: inbound ? "entrada" : "salida",
        product_id: original.product_id,
        quantity,
        person_name: personName,
        person_role: personRole,
        notes: `Devolución de ${original.movement_type} · ${original.product.description_es}`,
        location_label: String(body.location_label ?? "").trim(),
        location_id: String(body.location_id ?? "").trim() || null,
        inbound_kind: inbound ? "otro" : null,
        related_movement_id: original.id,
        movimiento_comentario: `Devolución del movimiento ${original.movement_number || original.id}`,
      });
      return Response.json({ ok: true, movements: [registered] }, { status: 201 });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Error al registrar" },
        { status: 400 },
      );
    }
  }

  const movementType = body.movement_type === "salida" ? "salida" : "entrada";

  let resolvedName = String(body.person_name ?? "").trim();
  let resolvedRole = String(body.person_role ?? "").trim();

  if (!resolvedName) {
    resolvedName = user.name;
    resolvedRole = ROLE_LABELS[user.role];
  } else if (!resolvedRole) {
    const roles = await listRoles();
    const match = roles.find(
      (row) =>
        row.display_name === resolvedName ||
        row.identity_sub === String(body.person_sub ?? ""),
    );
    resolvedRole =
      match && isAppRole(match.role)
        ? ROLE_LABELS[match.role]
        : ROLE_LABELS[user.role];
  }

  const inboundKind =
    movementType === "entrada" ? String(body.inbound_kind ?? "otro") : null;
  const outboundKind =
    movementType === "salida" ? String(body.outbound_kind ?? "") : null;

  if (movementType === "salida") {
    if (!outboundKind || !isOutboundKind(outboundKind)) {
      return Response.json(
        { error: "Seleccione el destino de la mercadería retirada" },
        { status: 400 },
      );
    }
    const destinationError = validateWithdrawDestination({
      outbound_kind: outboundKind,
      cliente_nombre: String(body.cliente_nombre ?? ""),
      movimiento_comentario: String(body.movimiento_comentario ?? ""),
    });
    if (destinationError) {
      return Response.json({ error: destinationError }, { status: 400 });
    }
  }

  const items = Array.isArray(body.items)
    ? (body.items as Record<string, unknown>[])
    : [body];

  try {
    const registered = [];
    for (const item of items) {
      await applyPackaging(item, "variant");
      const quantity = quantityFromItem(item);
      const detailParts: string[] = [];
      if (movementType === "entrada") {
        if (inboundKind === "proveedor") {
          detailParts.push(remitoNotes(body) || "Ingreso de proveedor");
        } else if (inboundKind === "inicial") {
          detailParts.push("Ingreso inicial");
        } else {
          detailParts.push(String(body.movimiento_comentario ?? "").trim());
        }
      } else {
        detailParts.push(
          outboundDestinationLabel({
            outbound_kind: outboundKind,
            cliente_nombre: String(body.cliente_nombre ?? ""),
            movimiento_comentario: String(body.movimiento_comentario ?? ""),
          }),
        );
        if (outboundKind !== "otro") {
          detailParts.push(String(body.movimiento_comentario ?? "").trim());
        }
      }

      registered.push(
        await registerMovement({
          movement_type: movementType,
          product_id: String(item.product_id ?? ""),
          quantity,
          person_name: resolvedName,
          person_role: resolvedRole,
          notes: detailParts.filter(Boolean).join(" · "),
          location_label: String(body.location_label ?? item.location_label ?? "").trim(),
          location_id:
            String(body.location_id ?? item.location_id ?? "").trim() || null,
          inbound_kind: movementType === "entrada" ? inboundKind : null,
          proveedor_nombre:
            movementType === "entrada" && inboundKind === "proveedor"
              ? String(body.proveedor_nombre ?? "").trim() || null
              : null,
          remito_fecha:
            movementType === "entrada" && inboundKind === "proveedor"
              ? String(body.remito_fecha ?? "") || null
              : null,
          remito_numero:
            movementType === "entrada" && inboundKind === "proveedor"
              ? String(body.remito_numero ?? "").trim() || null
              : null,
          remito_detalle:
            movementType === "entrada" && inboundKind === "proveedor"
              ? String(body.remito_detalle ?? "").trim() || null
              : null,
          outbound_kind: movementType === "salida" ? outboundKind : null,
          cliente_nombre:
            movementType === "salida" && outboundKind === "cliente"
              ? String(body.cliente_nombre ?? "").trim()
              : null,
          movimiento_comentario:
            String(body.movimiento_comentario ?? "").trim() || null,
        }),
      );
    }
    return Response.json({ ok: true, movements: registered }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al registrar" },
      { status: 400 },
    );
  }
}
