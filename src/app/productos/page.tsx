import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { CatalogSearch } from "@/components/catalog-search";
import { ProductCreateForm } from "@/components/product-create-form";
import { getSessionUser } from "@/lib/auth";
import { canWrite } from "@/lib/roles";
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
    listProducts(),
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
          foto de cada ítem. Con permiso de escritura se puede editar cada
          producto.
        </p>
      </header>

      <CatalogSearch
        products={products}
        initialQuery={params.q ?? ""}
        lang={lang}
        canEdit={canWrite(user.role)}
      />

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
