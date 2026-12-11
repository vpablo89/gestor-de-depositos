import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { RackGrid } from "@/components/rack-grid";
import { getRackOccupancy, listRacks } from "@/lib/warehouse";

async function RacksContent() {
  await connection();
  const racks = await listRacks();
  const occupancies = await Promise.all(
    racks.map(async (rack) => ({
      rack,
      occupancy: await getRackOccupancy(rack.id),
    })),
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Layout físico
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Dos racks · 16 posiciones · 3 niveles
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Cada celda representa un pallet. Tocá una posición ocupada para ver
          los productos (uno o varios) que contiene.
        </p>
      </header>
      <div className="space-y-6">
        {occupancies.map(({ rack, occupancy }) => (
          <RackGrid
            key={rack.id}
            title={rack.name}
            orientation={rack.orientation}
            occupancy={occupancy}
          />
        ))}
      </div>
    </div>
  );
}

export default function RacksPage() {
  return (
    <PageFrame>
      <Suspense fallback={<p className="text-[#5d7479]">Cargando racks…</p>}>
        <RacksContent />
      </Suspense>
    </PageFrame>
  );
}
