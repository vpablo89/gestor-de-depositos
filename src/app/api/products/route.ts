import { assertSameOriginMutation } from "@/lib/csrf";
import { getSessionUser, requireSessionUser } from "@/lib/auth";
import { isProductPresentation } from "@/lib/presentation";
import { canWrite } from "@/lib/roles";
import { createProduct, listProducts } from "@/lib/warehouse";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const { searchParams } = new URL(request.url);
  const products = await listProducts(searchParams.get("q") ?? "");
  return Response.json(products, {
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
    const product = await createProduct({
      code: String(body.code ?? "").trim(),
      numeric_code: String(body.numeric_code ?? "").trim(),
      description_es: String(body.description_es ?? "").trim(),
      description_en: String(body.description_en ?? "").trim(),
      detail: String(body.detail ?? "").trim(),
      presentation: isProductPresentation(body.presentation)
        ? body.presentation
        : null,
      content_unit: body.content_unit,
      content_amount: body.content_amount,
      electrode_diameter: body.electrode_diameter,
      electrode_type: body.electrode_type,
      electrode_length_cm: body.electrode_length_cm,
      quick: body.quick === true,
      brand: String(body.brand ?? "").trim(),
      category: String(body.category ?? "").trim(),
      weight_kg: body.weight_kg === "" || body.weight_kg == null ? null : Number(body.weight_kg),
      width_cm: body.width_cm === "" || body.width_cm == null ? null : Number(body.width_cm),
      height_cm: body.height_cm === "" || body.height_cm == null ? null : Number(body.height_cm),
      depth_cm: body.depth_cm === "" || body.depth_cm == null ? null : Number(body.depth_cm),
      stock: Number(body.stock ?? 0),
      expiry_date: body.expiry_date ? String(body.expiry_date) : null,
      photo_url: body.photo_url ? String(body.photo_url) : null,
      physical_details: String(body.physical_details ?? "").trim(),
    });
    return Response.json(product, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Error al crear" },
      { status: 400 },
    );
  }
}
