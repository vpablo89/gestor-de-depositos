import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser } from "@/lib/auth";
import { canWrite } from "@/lib/roles";
import { updateProduct } from "@/lib/warehouse";

function optionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function PATCH(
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
  const body = (await request.json()) as Record<string, unknown>;
  try {
    const product = await updateProduct(id, {
      code: String(body.code ?? "").trim(),
      numeric_code: String(body.numeric_code ?? "").trim(),
      description_es: String(body.description_es ?? "").trim(),
      description_en: String(body.description_en ?? "").trim(),
      detail: body.detail == null ? undefined : String(body.detail).trim(),
      presentation: "presentation" in body ? body.presentation : undefined,
      content_unit: body.content_unit,
      content_amount: body.content_amount,
      electrode_diameter: body.electrode_diameter,
      electrode_type: body.electrode_type,
      electrode_length_cm: body.electrode_length_cm,
      brand: String(body.brand ?? "").trim(),
      category: String(body.category ?? "").trim(),
      weight_kg: optionalNumber(body.weight_kg),
      width_cm: optionalNumber(body.width_cm),
      height_cm: optionalNumber(body.height_cm),
      depth_cm: optionalNumber(body.depth_cm),
      expiry_date: body.expiry_date ? String(body.expiry_date) : null,
      photo_url: body.photo_url ? String(body.photo_url).trim() : null,
      physical_details: String(body.physical_details ?? "").trim(),
    });
    return Response.json(product);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al actualizar" },
      { status: 400 },
    );
  }
}
