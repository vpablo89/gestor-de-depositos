import { listProductLocations } from "@/lib/warehouse";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const locations = await listProductLocations(id);
  return Response.json(locations, {
    headers: { "cache-control": "private, no-store" },
  });
}
