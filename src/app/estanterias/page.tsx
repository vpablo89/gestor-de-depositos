import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { ShelfEditor } from "@/components/shelf-editor";
import { getSessionUser } from "@/lib/auth";
import { listShelves } from "@/lib/warehouse";

async function ShelvesContent() {
  await connection();
  const [shelves, user] = await Promise.all([listShelves(), getSessionUser()]);
  const standard = shelves.filter((s) => s.kind === "standard");
  const aerial = shelves.filter((s) => s.kind === "aerial");

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Estanterías
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Dos estanterías + tres aéreas personalizables
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Las estanterías estándar permiten configurar alto, ancho y cantidad de
          niveles. Las aéreas se ajustan por largo y ancho.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl text-[#0b1d22]">
          Estanterías estándar
        </h2>
        <ShelfEditor shelves={standard} user={user} />
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl text-[#0b1d22]">
          Estanterías aéreas
        </h2>
        <ShelfEditor shelves={aerial} user={user} />
      </section>
    </div>
  );
}

export default function ShelvesPage() {
  return (
    <PageFrame>
      <Suspense
        fallback={<p className="text-[#5d7479]">Cargando estanterías…</p>}
      >
        <ShelvesContent />
      </Suspense>
    </PageFrame>
  );
}
