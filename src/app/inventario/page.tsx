import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { ProductCard } from "@/components/product-card";
import { listProducts, listShelves, getRackOccupancy, listRacks } from "@/lib/warehouse";
import { formatStock } from "@/lib/presentation";
import { levelLabel } from "@/lib/labels";

async function InventoryContent({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const lang = params.lang === "en" ? "en" : "es";
  const [products, shelves, racks] = await Promise.all([
    listProducts(),
    listShelves(),
    listRacks(),
  ]);
  const rackViews = await Promise.all(
    racks.map(async (rack) => ({
      rack,
      occupied: (await getRackOccupancy(rack.id)).filter((o) => o.pallet),
    })),
  );

  return (
    <div className="space-y-8">
      <header className="space-y-3 rounded-[2rem] border border-[#d7e4e7] bg-white/90 p-6 sm:p-8">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Acceso por QR
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Existencias del almacén
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Vista interactiva de productos con código, descripción, stock,
          medidas/peso, detalles físicos, traducción EN/ES y fotos.
        </p>
        <form className="flex gap-2">
          <select
            name="lang"
            defaultValue={lang}
            className="h-10 rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
          <button
            type="submit"
            className="h-10 rounded-xl bg-[#0b1d22] px-4 text-sm font-medium text-white"
          >
            Traducir etiquetas
          </button>
        </form>
      </header>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl text-[#0b1d22]">
          {lang === "es" ? "Catálogo con fotos" : "Catalog with photos"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} lang={lang} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl text-[#0b1d22]">
          {lang === "es" ? "Ocupación de racks" : "Rack occupancy"}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {rackViews.map(({ rack, occupied }) => (
            <div
              key={rack.id}
              className="rounded-3xl border border-[#d7e4e7] bg-white p-5"
            >
              <h3 className="font-heading text-xl text-[#0b1d22]">
                {rack.name}
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {occupied.map((slot) => (
                  <li key={slot.slot.id} className="rounded-xl bg-[#f7fbfc] px-3 py-2">
                    <span className="font-medium text-[#1f6f78]">
                      {slot.pallet?.label}
                    </span>{" "}
                    · P{slot.slot.position} · {levelLabel(slot.slot.level, lang)}{" "}
                    ·{" "}
                    {slot.items
                      .map((i) =>
                        lang === "es"
                          ? i.product.description_es
                          : i.product.description_en,
                      )
                      .join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl text-[#0b1d22]">
          {lang === "es" ? "Estanterías" : "Shelves"}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shelves.map((shelf) => (
            <div
              key={shelf.id}
              className="rounded-3xl border border-[#d7e4e7] bg-white p-5"
            >
              <h3 className="font-heading text-lg text-[#0b1d22]">
                {shelf.name}
              </h3>
              <p className="text-sm text-[#5d7479]">
                {shelf.kind === "aerial"
                  ? `${shelf.length_cm ?? "—"} × ${shelf.width_cm} cm`
                  : `${shelf.width_cm} × ${shelf.height_cm ?? "—"} cm · ${shelf.levels} niveles`}
              </p>
              <ul className="mt-3 space-y-1 text-sm text-[#0b1d22]">
                {shelf.items.map((item) => (
                  <li key={item.id}>
                    N{item.level}:{" "}
                    {lang === "es"
                      ? item.product.description_es
                      : item.product.description_en}{" "}
                    ({formatStock(item.product, item.quantity)})
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  return (
    <PageFrame>
      <Suspense
        fallback={<p className="text-[#5d7479]">Cargando inventario…</p>}
      >
        <InventoryContent searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
