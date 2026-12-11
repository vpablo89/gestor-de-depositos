"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import type { Product } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/labels";

function matchesQuery(product: Product, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return false;
  return [
    product.code,
    product.description_es,
    product.description_en,
    product.brand,
    product.category,
    product.physical_details,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export function PanelQuickSearch({
  products,
  user,
  children,
}: {
  products: Product[];
  user: SessionUser;
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stockOverrides, setStockOverrides] = useState<Record<string, number>>(
    {},
  );
  const searching = deferredQuery.trim().length >= 2;

  const catalog = useMemo(
    () =>
      products.map((p) =>
        stockOverrides[p.id] != null ? { ...p, stock: stockOverrides[p.id] } : p,
      ),
    [products, stockOverrides],
  );

  const results = useMemo(() => {
    if (!searching) return [];
    return catalog.filter((p) => matchesQuery(p, deferredQuery));
  }, [catalog, deferredQuery, searching]);

  const selected =
    selectedId != null
      ? (catalog.find((p) => p.id === selectedId) ?? null)
      : null;

  function clearSearch() {
    setQuery("");
    setSelectedId(null);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#d7e4e7] bg-white/95 p-4 shadow-[0_12px_40px_rgba(11,29,34,0.06)] sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
              Menú rápido
            </p>
            <h2 className="font-heading text-xl text-[#0b1d22]">
              Buscar productos
            </h2>
          </div>
          {searching || selected ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearSearch}
              className="text-[#5d7479]"
            >
              <X className="h-4 w-4" />
              Limpiar
            </Button>
          ) : null}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7a9095]" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedId(null);
            }}
            placeholder="Código o texto (mín. 2 caracteres)"
            className="h-11 pl-10"
            aria-label="Buscar productos"
          />
        </div>
        {!searching ? (
          <p className="mt-2 text-sm text-[#5d7479]">
            Escribí al menos 2 caracteres para ver coincidencias por código,
            descripción, marca o categoría.
          </p>
        ) : null}
      </section>

      {searching ? (
        selected ? (
          <ProductSearchDetail
            product={selected}
            user={user}
            onBack={() => setSelectedId(null)}
            onStockUpdated={(stock) =>
              setStockOverrides((prev) => ({ ...prev, [selected.id]: stock }))
            }
          />
        ) : results.length === 0 ? (
          <div className="rounded-3xl border border-[#d7e4e7] bg-white p-8 text-center">
            <p className="font-heading text-xl text-[#0b1d22]">
              No hay coincidencias
            </p>
            <p className="mt-2 text-sm text-[#5d7479]">
              No hay coincidencias para la palabra{" "}
              <span className="font-medium text-[#1f6f78]">
                “{deferredQuery.trim()}”
              </span>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[#5d7479]">
              {results.length} resultado{results.length === 1 ? "" : "s"}
            </p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {results.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(product.id)}
                    className="flex w-full gap-3 rounded-3xl border border-[#d7e4e7] bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-[#1f6f78]/40 hover:shadow-md"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={product.photo_url ?? "/placeholder-product.svg"}
                      alt=""
                      className="h-16 w-16 rounded-xl object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-[#0b1d22]">
                        {product.description_es}
                      </span>
                      <span className="mt-0.5 block text-xs text-[#5d7479]">
                        {product.code} · {product.brand || "Sin marca"}
                      </span>
                      <span className="mt-1 block text-sm text-[#1f6f78]">
                        Stock: {product.stock}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : (
        children
      )}
    </div>
  );
}

function ProductSearchDetail({
  product,
  user,
  onBack,
  onStockUpdated,
}: {
  product: Product;
  user: SessionUser;
  onBack: () => void;
  onStockUpdated: (stock: number) => void;
}) {
  const dims = [product.width_cm, product.height_cm, product.depth_cm]
    .filter((v) => v != null)
    .join(" × ");

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-[#1f6f78] underline-offset-4 hover:underline"
      >
        ← Volver a resultados
      </button>

      <article className="overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white shadow-[0_12px_40px_rgba(11,29,34,0.06)]">
        <div className="grid gap-0 md:grid-cols-[220px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.photo_url ?? "/placeholder-product.svg"}
            alt={product.description_es}
            className="h-52 w-full object-cover md:h-full"
          />
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Badge className="bg-[#0b1d22] text-white">{product.code}</Badge>
                <h3 className="mt-2 font-heading text-2xl text-[#0b1d22]">
                  {product.description_es}
                </h3>
                <p className="text-sm text-[#5d7479]">
                  {product.description_en}
                </p>
              </div>
              <div className="rounded-2xl bg-[#eef6f7] px-4 py-2 text-right">
                <p className="text-xs uppercase tracking-wide text-[#5d7479]">
                  {t("stock")}
                </p>
                <p className="font-heading text-3xl text-[#1f6f78]">
                  {product.stock}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-[#7a9095]">{t("brand")}</dt>
                <dd className="font-medium text-[#0b1d22]">
                  {product.brand || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#7a9095]">{t("category")}</dt>
                <dd className="font-medium text-[#0b1d22]">
                  {product.category || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#7a9095]">{t("weight")}</dt>
                <dd className="font-medium text-[#0b1d22]">
                  {product.weight_kg != null ? `${product.weight_kg} kg` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#7a9095]">{t("dimensions")}</dt>
                <dd className="font-medium text-[#0b1d22]">
                  {dims ? `${dims} cm` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#7a9095]">{t("expiry")}</dt>
                <dd className="font-medium text-[#0b1d22]">
                  {product.expiry_date || "—"}
                </dd>
              </div>
            </dl>
            <p className="text-sm text-[#5d7479]">
              <span className="font-medium text-[#1f6f78]">
                {t("physical")}:{" "}
              </span>
              {product.physical_details || "Sin detalles"}
            </p>
          </div>
        </div>
      </article>

      {canWrite(user.role) ? (
        <QuickMovementForm
          product={product}
          user={user}
          onDone={onStockUpdated}
        />
      ) : (
        <div className="rounded-3xl border border-[#d7e4e7] bg-[#f7fbfc] p-5 text-sm text-[#5d7479]">
          Tu rol ({ROLE_LABELS[user.role]}) es de solo lectura: podés ver el
          producto, pero no registrar entradas ni salidas.
        </div>
      )}
    </div>
  );
}

function QuickMovementForm({
  product,
  user,
  onDone,
}: {
  product: Product;
  user: SessionUser;
  onDone: (stock: number) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      setError(null);
      setOk(null);
      const quantity = Number(formData.get("quantity"));
      const movement_type =
        formData.get("movement_type") === "salida" ? "salida" : "entrada";
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          movement_type,
          product_id: product.id,
          quantity,
          person_name: formData.get("person_name"),
          location_label: formData.get("location_label"),
          notes: formData.get("notes"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el movimiento");
        return;
      }
      const nextStock =
        movement_type === "entrada"
          ? product.stock + quantity
          : product.stock - quantity;
      onDone(nextStock);
      setOk("Movimiento registrado correctamente");
    });
  }

  return (
    <form
      action={onSubmit}
      className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
    >
      <h3 className="font-heading text-xl text-[#0b1d22]">
        Registrar movimiento
      </h3>
      <p className="text-sm text-[#5d7479]">
        Producto fijo:{" "}
        <span className="font-medium text-[#0b1d22]">
          {product.code} · {product.description_es}
        </span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="panel_movement_type">Tipo</Label>
          <select
            id="panel_movement_type"
            name="movement_type"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            defaultValue="entrada"
          >
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="panel_quantity">Cantidad</Label>
          <Input
            id="panel_quantity"
            name="quantity"
            type="number"
            min={1}
            defaultValue={1}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="panel_person">Persona a cargo</Label>
          <Input
            id="panel_person"
            name="person_name"
            defaultValue={user.name}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="panel_location">Ubicación</Label>
          <Input
            id="panel_location"
            name="location_label"
            placeholder="Ej: Rack Este P3 N2"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="panel_notes">Notas</Label>
          <Input id="panel_notes" name="notes" placeholder="Observaciones" />
        </div>
      </div>
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      {ok ? <p className="text-sm text-[#1f6f78]">{ok}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
      >
        {pending ? "Guardando…" : "Registrar movimiento"}
      </Button>
    </form>
  );
}
