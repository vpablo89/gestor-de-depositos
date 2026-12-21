import { requireSessionUser } from "@/lib/auth";
import { listProductLocations } from "@/lib/warehouse";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const { id } = await context.params;
  const locations = await listProductLocations(id);
  return Response.json(locations, {
    headers: { "cache-control": "private, no-store" },
  });
}
