import { Suspense } from "react";
import { connection } from "next/server";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { PageFrame } from "@/components/page-frame";
import { MovementForm } from "@/components/movement-form";
import { getSessionUser } from "@/lib/auth";
import { listMovements, listProducts } from "@/lib/warehouse";
import { canViewReports } from "@/lib/roles";
import { outboundDestinationLabel } from "@/lib/outbound";
import { Badge } from "@/components/ui/badge";

async function MovementsContent() {
  await connection();
  const user = await getSessionUser();
  const canConsultReports = canViewReports(user.role);
  const [movements, products] = await Promise.all([
    canConsultReports ? listMovements(120) : Promise.resolve([]),
    listProducts(),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Operaciones
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Entradas y salidas
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          Cada movimiento genera un reporte con producto, cantidad, fecha,
          ubicación, destino y persona a cargo.
        </p>
      </header>

      <MovementForm products={products} user={user} />

      {canConsultReports ? (
      <div className="overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-[#f3f8f9] text-[#5d7479]">
              <tr>
                <th className="px-4 py-3 font-medium">Nº</th>
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Producto</th>
                <th className="px-4 py-3 font-medium">Cant.</th>
                <th className="px-4 py-3 font-medium">Persona</th>
                <th className="px-4 py-3 font-medium">Ubicación</th>
                <th className="px-4 py-3 font-medium">Destino</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-t border-[#e7eff1]">
                  <td className="px-4 py-3 font-medium text-[#0b1d22]">
                    {m.movement_number > 0 ? m.movement_number : "—"}
                  </td>
                  <td className="px-4 py-3 text-[#0b1d22]">
                    {format(new Date(m.created_at), "dd MMM yyyy HH:mm", {
                      locale: es,
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        m.movement_type === "entrada"
                          ? "bg-[#1f6f78] text-white"
                          : "bg-[#f0b429] text-[#1a1200]"
                      }
                    >
                      {m.movement_type === "interno" ? "interno" : m.movement_type}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#0b1d22]">
                      {m.product.description_es}
                    </p>
                    <p className="text-xs text-[#5d7479]">{m.product.code}</p>
                  </td>
                  <td className="px-4 py-3">{m.quantity}</td>
                  <td className="px-4 py-3">
                    <p>{m.person_name}</p>
                    <p className="text-xs text-[#5d7479]">{m.person_role}</p>
                  </td>
                  <td className="px-4 py-3 text-[#5d7479]">
                    {m.location_label || "—"}
                  </td>
                  <td className="px-4 py-3 text-[#5d7479]">
                    {m.movement_type === "salida"
                      ? outboundDestinationLabel({
                          outbound_kind: m.outbound_kind,
                          cliente_nombre: m.cliente_nombre,
                          movimiento_comentario: m.movimiento_comentario,
                        }) || "—"
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-5 text-sm text-[#5d7479]">
          Los reportes de movimientos los consultan administradores,
          propietarios o encargados.
        </p>
      )}
    </div>
  );
}

export default function MovementsPage() {
  return (
    <PageFrame>
      <Suspense
        fallback={<p className="text-[#5d7479]">Cargando movimientos…</p>}
      >
        <MovementsContent />
      </Suspense>
    </PageFrame>
  );
}
