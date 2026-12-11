import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { ProductCard } from "@/components/product-card";
import { ProductCreateForm } from "@/components/product-create-form";
import { getSessionUser } from "@/lib/auth";
import { listProducts } from "@/lib/warehouse";

async function ProductsContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; lang?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const lang = params.lang === "en" ? "en" : "es";
  const [products, user] = await Promise.all([
    listProducts(params.q ?? ""),
    getSessionUser(),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Catálogo
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Productos del depósito
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Código, descripción bilingüe, stock, medidas, peso, detalles físicos y
          foto de cada ítem.
        </p>
      </header>

      <form className="flex flex-col gap-3 sm:flex-row">
        <input
          name="q"
          defaultValue={params.q ?? ""}
          placeholder="Buscar por código, marca o descripción"
          className="h-10 flex-1 rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
        />
        <select
          name="lang"
          defaultValue={lang}
          className="h-10 rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
        >
          <option value="es">Etiquetas en español</option>
          <option value="en">Labels in English</option>
        </select>
        <button
          type="submit"
          className="h-10 rounded-xl bg-[#1f6f78] px-4 text-sm font-medium text-white"
        >
          Filtrar
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} lang={lang} />
        ))}
      </div>

      <ProductCreateForm user={user} />
    </div>
  );
}

export default function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; lang?: string }>;
}) {
  return (
    <PageFrame>
      <Suspense
        fallback={<p className="text-[#5d7479]">Cargando productos…</p>}
      >
        <ProductsContent searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
