import { requireSessionUser } from "@/lib/auth";
import {
  listWarehouseDestinations,
  listWarehousePositions,
} from "@/lib/warehouse";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const productId = new URL(request.url).searchParams.get("productId") ?? "";
  const positions = productId
    ? await listWarehousePositions(productId)
    : await listWarehouseDestinations();
  return Response.json(positions, {
    headers: { "cache-control": "private, no-store" },
  });
}
