import QRCode from "qrcode";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const target =
    searchParams.get("url") ||
    new URL("/inventario", request.url).toString();

  const svg = await QRCode.toString(target, {
    type: "svg",
    margin: 1,
    color: { dark: "#0f2a2e", light: "#00000000" },
  });

  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=60",
    },
  });
}
