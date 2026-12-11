import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { PageFrame } from "@/components/page-frame";

async function QrContent() {
  await connection();
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3457";
  const proto = h.get("x-forwarded-proto") || "http";
  const inventoryUrl = `${proto}://${host}/inventario`;
  const qrSrc = `/api/qr?url=${encodeURIComponent(inventoryUrl)}`;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header className="space-y-2 text-center">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Acceso rápido
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Código QR del inventario
        </h1>
        <p className="text-[#5d7479]">
          Escaneá este código para abrir la vista de existencias del depósito.
        </p>
      </header>

      <div className="rounded-[2rem] border border-[#d7e4e7] bg-white p-8 text-center shadow-[0_20px_60px_rgba(11,29,34,0.08)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrSrc}
          alt="QR hacia inventario"
          className="mx-auto h-64 w-64"
        />
        <p className="mt-4 break-all text-sm text-[#1f6f78]">{inventoryUrl}</p>
      </div>
    </div>
  );
}

export default function QrPage() {
  return (
    <PageFrame>
      <Suspense fallback={<p className="text-[#5d7479]">Generando QR…</p>}>
        <QrContent />
      </Suspense>
    </PageFrame>
  );
}
