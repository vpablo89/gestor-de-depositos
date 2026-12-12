import { listWarehousePositions } from "@/lib/warehouse";

export async function GET(request: Request) {
  const productId = new URL(request.url).searchParams.get("productId") ?? "";
  if (!productId) {
    return Response.json({ error: "Falta el producto" }, { status: 400 });
  }
  const positions = await listWarehousePositions(productId);
  return Response.json(positions, {
    headers: { "cache-control": "private, no-store" },
  });
}
