import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { PanelQuickSearch } from "@/components/panel-quick-search";
import {
  getDashboardStats,
  listRacks,
  getRackOccupancy,
  listProducts,
} from "@/lib/warehouse";
import { getSessionUser } from "@/lib/auth";
import { RackGrid } from "@/components/rack-grid";
import { Badge } from "@/components/ui/badge";

async function DashboardContent() {
  await connection();
  const [stats, racks, products, user] = await Promise.all([
    getDashboardStats(),
    listRacks(),
    listProducts(),
    getSessionUser(),
  ]);
  const este = racks.find((r) => r.orientation === "este") ?? racks[0];
  const occupancy = este ? await getRackOccupancy(este.id) : [];

  return (
    <PanelQuickSearch products={products} user={user}>
      <div className="space-y-8">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#0b1d22] text-white shadow-[0_30px_80px_rgba(11,29,34,0.35)]">
          <div
            className="absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "url(https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1600&q=80)",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b1d22] via-[#0b1d22]/88 to-[#0b1d22]/35" />
          <div className="relative grid gap-6 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div className="animate-fade-up space-y-4">
              <p className="text-sm font-medium uppercase tracking-[0.28em] text-[#f0b429]">
                Mi Depósito
              </p>
              <h1 className="max-w-xl font-heading text-4xl leading-tight sm:text-5xl">
                Stock, racks y movimientos en un solo mapa operativo
              </h1>
              <p className="max-w-lg text-base text-teal-50/80 sm:text-lg">
                Visualizá existencias, registrá entradas y salidas, y controlá
                vencimientos con roles de acceso claros.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/movimientos"
                  className="inline-flex h-10 items-center rounded-lg bg-[#f0b429] px-4 text-sm font-medium text-[#1a1200] transition hover:bg-[#ffc44d]"
                >
                  Registrar movimiento
                </Link>
                <Link
                  href="/inventario"
                  className="inline-flex h-10 items-center rounded-lg border border-white/30 bg-white/5 px-4 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Ver inventario QR
                </Link>
              </div>
            </div>
            <div className="animate-fade-up grid grid-cols-2 gap-3 [animation-delay:120ms]">
              {[
                { label: "Productos", value: stats.totalProducts },
                { label: "Stock total", value: stats.totalStock },
                {
                  label: "Ocupación racks",
                  value: `${stats.occupancyPercent}%`,
                },
                { label: "Salidas 30d", value: stats.salidas30 },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/10 bg-white/8 p-4 backdrop-blur"
                >
                  <p className="text-xs uppercase tracking-wide text-teal-100/70">
                    {item.label}
                  </p>
                  <p className="mt-2 font-heading text-3xl">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
          {este ? (
            <RackGrid
              title={este.name}
              orientation={este.orientation}
              occupancy={occupancy}
            />
          ) : null}
          <aside className="space-y-4">
            <div className="rounded-3xl border border-[#d7e4e7] bg-white/90 p-5">
              <h2 className="font-heading text-xl text-[#0b1d22]">
                Entradas recientes (30 días)
              </h2>
              <p className="mt-3 font-heading text-4xl text-[#1f6f78]">
                {stats.entradas30}
              </p>
              <p className="mt-1 text-sm text-[#5d7479]">
                Unidades ingresadas al depósito
              </p>
            </div>
            <div className="rounded-3xl border border-[#f0d2c0] bg-[#fff8f3] p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-heading text-xl text-[#0b1d22]">
                  Vencimientos
                </h2>
                <Badge className="animate-pulse-soft bg-[#c45c26] text-white">
                  {stats.expiring.length}
                </Badge>
              </div>
              <ul className="space-y-2">
                {stats.expiring.slice(0, 4).map((p) => (
                  <li key={p.id} className="text-sm text-[#0b1d22]">
                    <span className="font-medium">{p.code}</span> · vence{" "}
                    {p.expiry_date}
                  </li>
                ))}
                {stats.expiring.length === 0 ? (
                  <li className="text-sm text-[#5d7479]">
                    Sin alertas próximas.
                  </li>
                ) : null}
              </ul>
              <Link
                href="/metricas"
                className="mt-2 inline-flex text-sm font-medium text-[#c45c26] underline-offset-4 hover:underline"
              >
                Ver métricas
              </Link>
            </div>
          </aside>
        </section>
      </div>
    </PanelQuickSearch>
  );
}

export default function HomePage() {
  return (
    <PageFrame>
      <Suspense
        fallback={
          <div className="rounded-3xl border border-[#d7e4e7] bg-white/70 p-10 text-[#5d7479]">
            Preparando panel del depósito…
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </PageFrame>
  );
}
