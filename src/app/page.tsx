import { Suspense } from "react";
import { connection } from "next/server";
import { PageFrame } from "@/components/page-frame";
import { PanelQuickSearch } from "@/components/panel-quick-search";
import { listProducts } from "@/lib/warehouse";
import { getSessionUser } from "@/lib/auth";

async function DashboardContent() {
  await connection();
  const [products, user] = await Promise.all([
    listProducts(),
    getSessionUser(),
  ]);

  return <PanelQuickSearch products={products} user={user} />;
}

export default function HomePage() {
  return (
    <PageFrame>
      <Suspense
        fallback={
          <div className="rounded-3xl border border-[#d7e4e7] bg-white/70 p-10 text-[#5d7479]">
            Cargando panel…
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </PageFrame>
  );
}
