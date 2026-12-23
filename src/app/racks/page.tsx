import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { RacksBrowser } from "@/components/racks-browser";
import { getSessionUser } from "@/lib/auth";
import { getRackOccupancy, listProducts, listRacks } from "@/lib/warehouse";

async function RacksContent() {
  await connection();
  const [racks, products, user] = await Promise.all([
    listRacks(),
    listProducts(),
    getSessionUser(),
  ]);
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
          Cada recuadro es una posición del rack, ocupada o vacía. Arrastrá el
          carrusel en horizontal para cambiar de posición y en diagonal para
          cambiar de posición y de nivel a la vez, como en el rack real.
        </p>
      </header>
      <RacksBrowser racks={occupancies} products={products} user={user} />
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
