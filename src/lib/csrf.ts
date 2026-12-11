export function assertSameOriginMutation(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === null) {
    return null;
  }
  if (site === "same-origin" || site === "none") {
    return null;
  }
  return Response.json(
    { error: "Solicitud cruzada rechazada" },
    { status: 403 },
  );
}
