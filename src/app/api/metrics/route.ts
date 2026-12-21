import { requireSessionUser } from "@/lib/auth";
import { getMetrics } from "@/lib/warehouse";

export async function GET(request: Request) {
  const session = await requireSessionUser(request);
  if (session.error) return session.error;
  const { searchParams } = new URL(request.url);
  const to = searchParams.get("to") ?? new Date().toISOString();
  const from =
    searchParams.get("from") ??
    new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const metrics = await getMetrics(from, to);
  return Response.json(metrics, {
    headers: { "cache-control": "private, no-store" },
  });
}
