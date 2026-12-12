"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { Movement, Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
  }, [filter, page]);

  return (
    <section className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5">
      <div>
        <h2 className="font-heading text-xl text-[#0b1d22]">
          Historial de movimientos
        </h2>
        <p className="mt-1 text-sm text-[#5d7479]">
          Entradas, salidas y movimientos internos. {pageSize} por página.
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
                  {item.product.description_es}
                </p>
                <p className="text-xs text-[#5d7479]">
                  {item.product.code} · {item.quantity} u. · {item.person_name}
                </p>
                <p className="mt-1 text-sm text-[#5d7479]">
                  {item.movement_type === "interno"
                    ? `${item.source_location_label ?? "—"} → ${item.dest_location_label ?? "—"}`
                    : item.location_label || "—"}
                </p>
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
