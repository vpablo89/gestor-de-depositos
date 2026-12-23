"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { Movement, Product } from "@/lib/types";
import { formatStock } from "@/lib/presentation";
import { outboundDestinationLabel } from "@/lib/outbound";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type HistoryItem = Movement & { product: Product };
type Filter = "todos" | "entrada" | "salida" | "interno";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "todos", label: "Todos" },
  { id: "entrada", label: "Solo entradas" },
  { id: "salida", label: "Solo salidas" },
  { id: "interno", label: "Solo movimientos internos" },
];

const TYPE_LABEL: Record<HistoryItem["movement_type"], string> = {
  entrada: "Entrada",
  salida: "Salida",
  interno: "Interno",
};

export function MovementHistory() {
  const [filter, setFilter] = useState<Filter>("todos");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [proveedor, setProveedor] = useState("");
  const [remitoFecha, setRemitoFecha] = useState("");
  const [remitoDetalle, setRemitoDetalle] = useState("");
  const [savingRemito, setSavingRemito] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const pageSize = 15;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      type: filter,
    });
    fetch(`/api/movements?${params.toString()}`)
      .then(async (response) => {
        const body = (await response.json()) as {
          items?: HistoryItem[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(body.error ?? "No se pudo cargar");
        if (cancelled) return;
        setItems(body.items ?? []);
        setTotal(body.total ?? 0);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : "No se pudo cargar");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadKey]);

  return (
    <section className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5">
      <div>
        <h2 className="font-heading text-xl text-[#0b1d22]">
          Reportes de movimientos
        </h2>
        <p className="mt-1 text-sm text-[#5d7479]">
          Cada movimiento genera un reporte con producto, cantidad, lugar,
          destino y persona. {pageSize} por página.
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Filtrar movimientos</legend>
        {FILTERS.map((item) => (
          <label
            key={item.id}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
              filter === item.id
                ? "bg-[#0b1d22] text-white"
                : "bg-[#eef6f7] text-[#0b1d22]"
            }`}
          >
            <input
              type="radio"
              name="history-filter"
              className="sr-only"
              checked={filter === item.id}
              onChange={() => {
                setFilter(item.id);
                setPage(1);
              }}
            />
            {item.label}
          </label>
        ))}
      </fieldset>
      {loading ? (
        <p className="text-sm text-[#5d7479]">Cargando movimientos…</p>
      ) : error ? (
        <p className="text-sm text-[#c45c26]">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[#5d7479]">No hay movimientos para este filtro.</p>
      ) : (
        <ul className="divide-y divide-[#e7eff1]">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-[#0b1d22]">
                  {item.movement_number > 0
                    ? `Nº ${item.movement_number} · ${item.product.description_es}`
                    : item.product.description_es}
                </p>
                <p className="text-xs text-[#5d7479]">
                  {item.product.code} · {formatStock(item.product, item.quantity)} ·{" "}
                  {item.person_name}
                </p>
                <p className="mt-1 text-sm text-[#5d7479]">
                  {item.movement_type === "interno"
                    ? `${item.source_location_label ?? "—"} → ${item.dest_location_label ?? "—"}`
                    : item.location_label || "—"}
                </p>
                {item.movement_type === "salida" ? (
                  <p className="mt-1 text-xs text-[#5d7479]">
                    Destino:{" "}
                    {outboundDestinationLabel({
                      outbound_kind: item.outbound_kind,
                      cliente_nombre: item.cliente_nombre,
                      movimiento_comentario: item.movimiento_comentario,
                    }) || "—"}
                  </p>
                ) : null}
                {item.inbound_kind === "inicial" ? (
                  <p className="mt-1 text-xs text-[#5d7479]">Ingreso inicial</p>
                ) : null}
                {item.inbound_kind === "proveedor" ? (
                  <p className="mt-1 text-xs text-[#5d7479]">
                    {[
                      item.proveedor_nombre
                        ? `Proveedor ${item.proveedor_nombre}`
                        : "Remito pendiente",
                      item.remito_fecha,
                      item.remito_detalle,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                {item.inbound_kind === "proveedor" &&
                (!item.proveedor_nombre ||
                  !item.remito_fecha ||
                  !item.remito_detalle) ? (
                  editingId === item.id ? (
                    <div className="mt-3 space-y-2 rounded-2xl bg-[#f7fbfc] p-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`proveedor-${item.id}`}>
                          Nombre del proveedor
                        </Label>
                        <Input
                          id={`proveedor-${item.id}`}
                          value={proveedor}
                          onChange={(event) => setProveedor(event.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`fecha-${item.id}`}>Fecha del remito</Label>
                        <Input
                          id={`fecha-${item.id}`}
                          type="date"
                          value={remitoFecha}
                          onChange={(event) => setRemitoFecha(event.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`detalle-${item.id}`}>
                          Detalle del remito
                        </Label>
                        <Input
                          id={`detalle-${item.id}`}
                          value={remitoDetalle}
                          onChange={(event) => setRemitoDetalle(event.target.value)}
                        />
                      </div>
                      <Button
                        type="button"
                        disabled={savingRemito}
                        onClick={() => {
                          setSavingRemito(true);
                          fetch("/api/movements", {
                            method: "PATCH",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({
                              id: item.id,
                              proveedor_nombre: proveedor,
                              remito_fecha: remitoFecha,
                              remito_detalle: remitoDetalle,
                            }),
                          })
                            .then(async (response) => {
                              const body = (await response.json()) as {
                                error?: string;
                              };
                              if (!response.ok) {
                                throw new Error(
                                  body.error ?? "No se pudo guardar el remito",
                                );
                              }
                              setEditingId(null);
                              setReloadKey((current) => current + 1);
                            })
                            .catch((reason: unknown) => {
                              setError(
                                reason instanceof Error
                                  ? reason.message
                                  : "No se pudo guardar el remito",
                              );
                            })
                            .finally(() => setSavingRemito(false));
                        }}
                      >
                        Guardar remito
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-2"
                      onClick={() => {
                        setEditingId(item.id);
                        setProveedor(item.proveedor_nombre ?? "");
                        setRemitoFecha(item.remito_fecha ?? "");
                        setRemitoDetalle(item.remito_detalle ?? "");
                      }}
                    >
                      Completar remito
                    </Button>
                  )
                ) : null}
              </div>
              <div className="text-right">
                <Badge
                  className={
                    item.movement_type === "entrada"
                      ? "bg-[#1f6f78] text-white"
                      : item.movement_type === "interno"
                        ? "bg-[#0b1d22] text-white"
                        : "bg-[#f0b429] text-[#1a1200]"
                  }
                >
                  {TYPE_LABEL[item.movement_type]}
                </Badge>
                <p className="mt-1 text-xs text-[#5d7479]">
                  {format(new Date(item.created_at), "dd MMM yyyy HH:mm", {
                    locale: es,
                  })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={page <= 1 || loading}
          onClick={() => setPage((current) => Math.max(1, current - 1))}
        >
          Anterior
        </Button>
        <p className="text-sm text-[#5d7479]">
          Página {page} de {pages}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={page >= pages || loading}
          onClick={() => setPage((current) => current + 1)}
        >
          Siguiente
        </Button>
      </div>
    </section>
  );
}
