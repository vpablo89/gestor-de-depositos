"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { Product } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/labels";
import { ProductEditorDialog } from "@/components/product-editor-dialog";
import { ProductMovementForm } from "@/components/product-movement-form";
import { MovementHistory } from "@/components/movement-history";
import { RegisterOperationForm } from "@/components/register-operation-form";
import { WithdrawProduct } from "@/components/withdraw-product";

type QuickMode = "stock" | "retirar" | "registro" | "historial";

const QUICK_MODES: Array<{ id: QuickMode; label: string }> = [
  { id: "stock", label: "Consultar stock" },
  { id: "retirar", label: "Retirar producto/s" },
  { id: "registro", label: "Registrar entradas / movimientos internos" },
  { id: "historial", label: "Ver historial de movimientos" },
];

const RECENT_PRODUCTS_KEY = "deposito.productSearches.v2";
const LEGACY_SEARCHES_KEY = "deposito.productSearches.v1";
const RECENT_SEARCH_LIMIT = 10;

type RecentProduct = {
  productId?: string;
  query?: string;
  at: number;
};

function readRecentProducts(): RecentProduct[] {
  try {
    const raw = window.localStorage.getItem(RECENT_PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentProduct[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item != null &&
          typeof item.productId === "string" &&
          item.productId.trim() !== "",
      )
      .slice(0, RECENT_SEARCH_LIMIT)
      .map((item) => ({
        productId: item.productId?.trim() ?? "",
        at: Number(item.at) || 0,
      }));
  } catch {
    return [];
  }
}

function writeRecentProducts(items: RecentProduct[]) {
  window.localStorage.setItem(RECENT_PRODUCTS_KEY, JSON.stringify(items));
}

function migrateLegacyQueries(products: Product[]): RecentProduct[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{ query?: string; at?: number }>;
    if (!Array.isArray(parsed)) return [];
    const next: RecentProduct[] = [];
    for (const item of parsed) {
      const q = typeof item.query === "string" ? item.query.trim() : "";
      if (q.length < 2) continue;
      const matches = products.filter((product) => matchesQuery(product, q));
      if (matches.length !== 1) continue;
      if (next.some((entry) => entry.productId === matches[0].id)) continue;
      next.push({ productId: matches[0].id, at: Number(item.at) || 0 });
      if (next.length >= RECENT_SEARCH_LIMIT) break;
    }
    return next;
  } catch {
    return [];
  }
}

function matchesQuery(product: Product, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return false;
  return [
    product.code,
    product.description_es,
    product.description_en,
    product.brand,
    product.category,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export function PanelQuickSearch({
  products,
  user,
}: {
  products: Product[];
  user: SessionUser;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stockOverrides, setStockOverrides] = useState<Record<string, number>>(
    {},
  );
  const [savedProducts, setSavedProducts] = useState<Record<string, Product>>(
    {},
  );
  const [recent, setRecent] = useState<RecentProduct[]>([]);
  const [mode, setMode] = useState<QuickMode>("stock");
  const [includeZeroStock, setIncludeZeroStock] = useState(false);
  const trimmedQuery = query.trim();
  const searching = trimmedQuery.length >= 2;
  const usesSearch = mode === "stock" || mode === "retirar";

  useEffect(() => {
    const current = readRecentProducts();
    if (current.length > 0) {
      setRecent(current);
      return;
    }
    if (window.localStorage.getItem(LEGACY_SEARCHES_KEY) == null) return;
    const migrated = migrateLegacyQueries(products);
    window.localStorage.removeItem(LEGACY_SEARCHES_KEY);
    if (migrated.length === 0) return;
    writeRecentProducts(migrated);
    setRecent(migrated);
  }, [products]);

  function rememberProduct(productId: string) {
    setRecent((prev) => {
      const next = [
        { productId, at: Date.now() },
        ...prev.filter((item) => item.productId !== productId),
      ].slice(0, RECENT_SEARCH_LIMIT);
      writeRecentProducts(next);
      return next;
    });
  }

  const catalog = useMemo(() => {
    const byId = new Map(products.map((product) => [product.id, product]));
    for (const product of Object.values(savedProducts)) {
      byId.set(product.id, product);
    }
    return [...byId.values()].map((product) =>
      stockOverrides[product.id] != null
        ? { ...product, stock: stockOverrides[product.id] }
        : product,
    );
  }, [products, savedProducts, stockOverrides]);

  const results = useMemo(() => {
    if (!searching) return [];
    return catalog.filter((product) => {
      if (!matchesQuery(product, trimmedQuery)) return false;
      if (mode === "retirar" || (mode === "stock" && !includeZeroStock)) {
        return product.stock > 0;
      }
      return true;
    });
  }, [catalog, includeZeroStock, mode, searching, trimmedQuery]);

  const recentProducts = useMemo(() => {
    const seen = new Set<string>();
    const items: Product[] = [];
    for (const item of recent) {
      const legacyQuery = item.query ?? "";
      const matches = item.productId
        ? catalog.filter((product) => product.id === item.productId)
        : legacyQuery
          ? catalog.filter((product) => matchesQuery(product, legacyQuery))
          : [];
      if (matches.length !== 1) continue;
      const product = matches[0];
      if (seen.has(product.id)) continue;
      if (!includeZeroStock && product.stock <= 0) continue;
      seen.add(product.id);
      items.push(product);
      if (items.length >= RECENT_SEARCH_LIMIT) break;
    }
    return items;
  }, [catalog, includeZeroStock, recent]);

  function rememberCommittedSearch() {
    const matches = catalog.filter((product) =>
      matchesQuery(product, trimmedQuery),
    );
    if (matches.length === 1) rememberProduct(matches[0].id);
  }

  function openProduct(product: Product) {
    rememberProduct(product.id);
    setQuery(product.code);
    setSelectedId(product.id);
  }

  const selected =
    selectedId != null
      ? (catalog.find((p) => p.id === selectedId) ?? null)
      : null;

  function clearSearch() {
    setQuery("");
    setSelectedId(null);
  }

  function changeMode(next: QuickMode) {
    setMode(next);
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
              {QUICK_MODES.find((item) => item.id === mode)?.label}
            </h2>
          </div>
          {usesSearch && (searching || selected) ? (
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
        <fieldset className="mb-4 flex flex-wrap gap-2">
          <legend className="sr-only">Acción del menú rápido</legend>
          {QUICK_MODES.map((item) => (
            <label
              key={item.id}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
                mode === item.id
                  ? "bg-[#f0b429] font-medium text-[#1a1200]"
                  : "bg-[#eef6f7] text-[#0b1d22]"
              }`}
            >
              <input
                type="radio"
                name="quick-mode"
                className="sr-only"
                checked={mode === item.id}
                onChange={() => changeMode(item.id)}
              />
              {item.label}
            </label>
          ))}
        </fieldset>
        {mode === "stock" ? (
          <fieldset className="mb-4">
            <legend className="mb-2 text-sm text-[#5d7479]">
              Ver resultados con stock en 0
            </legend>
            <div className="flex flex-wrap gap-4 text-sm text-[#0b1d22]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="zero-stock"
                  checked={!includeZeroStock}
                  onChange={() => setIncludeZeroStock(false)}
                />
                No
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="zero-stock"
                  checked={includeZeroStock}
                  onChange={() => setIncludeZeroStock(true)}
                />
                Sí
              </label>
            </div>
          </fieldset>
        ) : null}
        {usesSearch ? (
        <>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7a9095]" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedId(null);
            }}
            onBlur={rememberCommittedSearch}
            onKeyDown={(e) => {
              if (e.key === "Enter") rememberCommittedSearch();
            }}
            placeholder="Código o texto (mín. 2 caracteres)"
            className="h-11 pl-10"
            aria-label="Buscar productos"
          />
        </div>
        {!searching ? (
          <p className="mt-2 text-sm text-[#5d7479]">
            {mode === "retirar"
              ? "Solo aparecen productos con stock mayor a 0."
              : "Escribí al menos 2 caracteres para buscar por código, nombre, marca o categoría."}
          </p>
        ) : null}
        </>
        ) : null}
      </section>

      {mode === "registro" ? (
        <RegisterOperationForm
          products={catalog}
          user={user}
          onStockChange={(productId, stock) =>
            setStockOverrides((prev) => ({ ...prev, [productId]: stock }))
          }
        />
      ) : mode === "historial" ? (
        <MovementHistory />
      ) : searching ? (
        selected && mode === "retirar" ? (
          <WithdrawProduct
            product={selected}
            user={user}
            onBack={() => setSelectedId(null)}
            onStockUpdated={(stock) =>
              setStockOverrides((prev) => ({ ...prev, [selected.id]: stock }))
            }
          />
        ) : selected ? (
          <ProductSearchDetail
            product={selected}
            products={catalog}
            user={user}
            allowMovement={false}
            onBack={() => setSelectedId(null)}
            onStockUpdated={(stock) =>
              setStockOverrides((prev) => ({ ...prev, [selected.id]: stock }))
            }
            onProductChange={(next) => {
              setSavedProducts((prev) => ({ ...prev, [next.id]: next }));
              setSelectedId(next.id);
              rememberProduct(next.id);
            }}
          />
        ) : results.length === 0 ? (
          <div className="rounded-3xl border border-[#d7e4e7] bg-white p-8 text-center">
            <p className="font-heading text-xl text-[#0b1d22]">
              No hay coincidencias
            </p>
            <p className="mt-2 text-sm text-[#5d7479]">
              No hay coincidencias para la palabra{" "}
              <span className="font-medium text-[#1f6f78]">
                “{trimmedQuery}”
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
                    onClick={() => openProduct(product)}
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
      ) : mode === "stock" ? (
        <section className="space-y-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
              Historial
            </p>
            <h2 className="font-heading text-xl text-[#0b1d22]">
              Búsquedas recientes
            </h2>
          </div>
          {recentProducts.length === 0 ? (
            <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
              Cuando abras un producto desde la búsqueda, queda acá para
              volver a verlo.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {recentProducts.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => openProduct(product)}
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
          )}
        </section>
      ) : (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
          Buscá un producto con stock para ver en qué lugar está y retirarlo.
        </p>
      )}
    </div>
  );
}

function ProductSearchDetail({
  product,
  products,
  user,
  allowMovement = true,
  onBack,
  onStockUpdated,
  onProductChange,
}: {
  product: Product;
  products: Product[];
  user: SessionUser;
  allowMovement?: boolean;
  onBack: () => void;
  onStockUpdated: (stock: number) => void;
  onProductChange: (product: Product) => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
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
                Descripción gráfica:{" "}
              </span>
              {product.physical_details || "Sin descripción gráfica"}
            </p>
            {canWrite(user.role) ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                Editar ficha
              </Button>
            ) : null}
          </div>
        </div>
      </article>
      <ProductEditorDialog
        open={editOpen}
        product={product}
        onOpenChange={setEditOpen}
        onSaved={onProductChange}
      />

      {allowMovement && canWrite(user.role) ? (
        <ProductMovementForm
          product={product}
          products={products}
          user={user}
          onDone={onStockUpdated}
          onProductChange={onProductChange}
        />
      ) : allowMovement ? (
        <div className="rounded-3xl border border-[#d7e4e7] bg-[#f7fbfc] p-5 text-sm text-[#5d7479]">
          Tu rol ({ROLE_LABELS[user.role]}) es de solo lectura: podés ver el
          producto, pero no registrar entradas ni salidas.
        </div>
      ) : null}
    </div>
  );
}
