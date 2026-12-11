import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { MetricsPanel } from "@/components/metrics-panel";
import { getMetrics } from "@/lib/warehouse";

async function MetricsContent() {
  await connection();
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 90);
  const metrics = await getMetrics(from.toISOString(), to.toISOString());

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Optimización
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Métricas del depósito
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Filtrá por fechas para ver entradas/salidas mensuales, promedios,
          productos con mayor y menor salida, y avisos de vencimiento.
        </p>
      </header>
      <MetricsPanel initial={metrics} />
    </div>
  );
}

export default function MetricsPage() {
  return (
    <PageFrame>
      <Suspense fallback={<p className="text-[#5d7479]">Cargando métricas…</p>}>
        <MetricsContent />
      </Suspense>
    </PageFrame>
  );
}
