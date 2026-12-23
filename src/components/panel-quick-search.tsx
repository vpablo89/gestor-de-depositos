"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { Product } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/labels";
import {
  catalogProductKey,
  describeGroupedStock,
  describeStock,
  formatPresentation,
  groupCatalogProducts,
} from "@/lib/presentation";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_HINT,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";
import { canViewReports } from "@/lib/roles";
import { MovementHistory } from "@/components/movement-history";
import { RegisterOperationForm } from "@/components/register-operation-form";
import { WithdrawProduct } from "@/components/withdraw-product";
import { WithdrawSuccessAlert } from "@/components/withdraw-success-alert";

type QuickMode = "stock" | "retirar" | "registro" | "historial";

const QUICK_MODES: Array<{ id: QuickMode; label: string }> = [
  { id: "stock", label: "Consultar stock" },
  { id: "retirar", label: "Retirar producto/s" },
  { id: "registro", label: "Registrar entradas / movimientos internos" },
  { id: "historial", label: "Ver reportes de movimientos" },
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
  return matchesProductSearch(product, query);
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
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const quickModes = canViewReports(user.role)
    ? QUICK_MODES
    : QUICK_MODES.filter((item) => item.id !== "historial");
  const trimmedQuery = query.trim();
  const searching = productSearchReady(trimmedQuery);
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
  const groupedResults = useMemo(
    () => groupCatalogProducts(results),
    [results],
  );

  const recentProducts = useMemo(() => {
    const seenKeys = new Set<string>();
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
      const key = catalogProductKey(product);
      if (seenKeys.has(key)) continue;
      const siblings = catalog.filter((entry) => {
        if (catalogProductKey(entry) !== key) return false;
        if (!includeZeroStock && entry.stock <= 0) return false;
        return true;
      });
      if (siblings.length === 0) continue;
      seenKeys.add(key);
      items.push(...siblings);
      if (seenKeys.size >= RECENT_SEARCH_LIMIT) break;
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
    setQuery(product.numeric_code || product.code);
    setSelectedId(product.id);
  }

  function withdrawProduct(product: Product) {
    openProduct(product);
    setMode("retirar");
  }

  const selected =
    selectedId != null
      ? (catalog.find((p) => p.id === selectedId) ?? null)
      : null;
  const selectedVariants = useMemo(() => {
    if (!selected) return [];
    const key = catalogProductKey(selected);
    return groupCatalogProducts(
      catalog.filter((product) => {
        if (catalogProductKey(product) !== key) return false;
        if (mode === "retirar" || (mode === "stock" && !includeZeroStock)) {
          return product.stock > 0 || product.id === selected.id;
        }
        return true;
      }),
    )[0] ?? [selected];
  }, [catalog, includeZeroStock, mode, selected]);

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
              {quickModes.find((item) => item.id === mode)?.label}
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
          {quickModes.map((item) => (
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
            placeholder={PRODUCT_SEARCH_PLACEHOLDER}
            className="h-11 pl-10"
            aria-label="Buscar productos"
          />
        </div>
        {!searching ? (
          <p className="mt-2 text-sm text-[#5d7479]">
            {mode === "retirar"
              ? "Solo aparecen productos con stock mayor a 0."
              : PRODUCT_SEARCH_HINT}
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
          onProductCreated={(product) =>
            setSavedProducts((prev) => ({ ...prev, [product.id]: product }))
          }
        />
      ) : mode === "historial" ? (
        canViewReports(user.role) ? (
          <MovementHistory />
        ) : (
          <p className="rounded-3xl border border-[#d7e4e7] bg-white p-5 text-sm text-[#5d7479]">
            Los reportes de movimientos los consultan administradores,
            propietarios o encargados.
          </p>
        )
      ) : searching ? (
        selected && mode === "retirar" ? (
          <WithdrawProduct
            product={selected}
            variants={selectedVariants}
            catalog={catalog}
            user={user}
            onBack={() => setSelectedId(null)}
            onSelectVariant={(product) => setSelectedId(product.id)}
            onStockUpdated={(productId, stock) =>
              setStockOverrides((prev) => ({ ...prev, [productId]: stock }))
            }
            onCompleted={(summary) => {
              clearSearch();
              setWithdrawSuccess(summary);
            }}
          />
        ) : selected ? (
          <ProductSearchDetail
            product={selected}
            variants={selectedVariants}
            onBack={() => setSelectedId(null)}
            onSelectVariant={(product) => setSelectedId(product.id)}
            onWithdraw={() => withdrawProduct(selected)}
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
          <div className="mx-auto w-full max-w-3xl space-y-3">
            <p className="text-sm text-[#5d7479]">
              {groupedResults.length} resultado
              {groupedResults.length === 1 ? "" : "s"}
            </p>
            <ProductResultList
              groups={groupedResults}
              onOpen={openProduct}
              onWithdraw={withdrawProduct}
            />
          </div>
        )
      ) : mode === "stock" ? (
        <section className="mx-auto w-full max-w-3xl space-y-3">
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
            <ProductResultList
              groups={groupCatalogProducts(recentProducts)}
              onOpen={openProduct}
              onWithdraw={withdrawProduct}
            />
          )}
        </section>
      ) : (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
          Buscá un producto con stock para ver en qué lugar está y retirarlo.
        </p>
      )}
      <WithdrawSuccessAlert
        open={withdrawSuccess != null}
        summary={withdrawSuccess ?? ""}
        onClose={() => setWithdrawSuccess(null)}
      />
    </div>
  );
}

function stockTone(stock: number) {
  return stock > 0 ? "text-[#0f6b2c]" : "text-[#c62828]";
}

function stockBadgeTone(stock: number) {
  return stock > 0
    ? "bg-[#d9f2df] text-[#0f6b2c] ring-1 ring-[#8fd4a3]"
    : "bg-[#fdecea] text-[#c62828] ring-1 ring-[#f0b4ae]";
}

function productPhotoSrc(product: Product) {
  return product.photo_url ?? "/placeholder-product.svg";
}

function ProductPhotoThumb({
  src,
  alt,
  size = "md",
}: {
  src: string;
  alt: string;
  size?: "md" | "lg";
}) {
  const [open, setOpen] = useState(false);
  const sizeClass = size === "lg" ? "h-24 w-24" : "h-16 w-16";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`shrink-0 overflow-hidden rounded-2xl border border-[#d7e4e7] bg-[#e8f1f3] ${sizeClass}`}
        aria-label={`Agrandar foto de ${alt}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="h-full w-full object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-white sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{alt}</DialogTitle>
            <DialogDescription>Foto del producto</DialogDescription>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            className="max-h-[70vh] w-full rounded-xl bg-[#e8f1f3] object-contain"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ProductResultList({
  groups,
  onOpen,
  onWithdraw,
}: {
  groups: Product[][];
  onOpen: (product: Product) => void;
  onWithdraw: (product: Product) => void;
}) {
  return (
    <ul className="overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white">
      {groups.map((group) => {
        const product = group[0];
        if (!product) return null;
        const stock = group.reduce(
          (sum, item) => sum + Math.max(0, item.stock),
          0,
        );
        const grouped = describeGroupedStock(
          group.map((item) => ({
            product: item,
            quantity: Math.max(0, item.stock),
          })),
        );
        const stockInfo =
          group.length === 1
            ? describeStock(product, Math.max(0, product.stock))
            : {
                packages: grouped.packages,
                perPackage: null,
                total: grouped.total,
              };
        const code = product.numeric_code || product.code;
        const actionProduct =
          group.find((item) => item.stock > 0) ?? product;
        return (
          <li
            key={group.map((item) => item.id).join("-")}
            className="border-b border-[#e4eef0] last:border-b-0"
          >
            <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <ProductPhotoThumb
                src={productPhotoSrc(product)}
                alt={product.description_es}
              />
              <button
                type="button"
                onClick={() => onOpen(actionProduct)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block text-sm text-[#5d7479]">{code}</span>
                <span className="block font-medium text-[#0b1d22]">
                  {product.description_es}
                </span>
                {group.length > 1
                  ? grouped.variants.map((variant, index) => (
                      <span
                        key={group[index]?.id ?? index}
                        className="mt-0.5 block text-xs text-[#1f6f78]"
                      >
                        {[variant.packages, variant.perPackage, variant.total]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ))
                  : stockInfo.perPackage && !stockInfo.packages ? (
                      <span className="block text-xs text-[#1f6f78]">
                        {stockInfo.perPackage}
                      </span>
                    ) : formatPresentation(product) && !stockInfo.packages ? (
                      <span className="block text-xs text-[#1f6f78]">
                        {formatPresentation(product)}
                      </span>
                    ) : null}
              </button>
              <span
                className={`inline-flex min-w-[5.5rem] shrink-0 flex-col items-center rounded-2xl px-3 py-1.5 ${stockBadgeTone(stock)}`}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wide">
                  {t("stock")}
                </span>
                {stockInfo.packages ? (
                  <span className="font-heading text-xl font-bold leading-none">
                    {stockInfo.packages}
                  </span>
                ) : null}
                {stockInfo.perPackage && stockInfo.packages ? (
                  <span className="mt-1 max-w-[9.5rem] text-center text-[11px] leading-tight">
                    {stockInfo.perPackage}
                  </span>
                ) : null}
                <span
                  className={`font-heading font-bold leading-none ${
                    stockInfo.packages
                      ? "mt-1 max-w-[9.5rem] text-center text-sm"
                      : stockInfo.total.length > 6
                        ? "max-w-[9.5rem] text-center text-sm"
                        : "text-3xl"
                  }`}
                >
                  {stockInfo.total}
                </span>
              </span>
              <Button
                type="button"
                disabled={stock <= 0}
                onClick={() => onWithdraw(actionProduct)}
                className="bg-[#f0b429] text-[#1a1200] hover:bg-[#e0a61f]"
              >
                Retirar
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ProductSearchDetail({
  product,
  variants,
  onBack,
  onSelectVariant,
  onWithdraw,
}: {
  product: Product;
  variants: Product[];
  onBack: () => void;
  onSelectVariant: (product: Product) => void;
  onWithdraw: () => void;
}) {
  const packingVariants = variants.length > 0 ? variants : [product];
  const stock = packingVariants.reduce(
    (sum, item) => sum + Math.max(0, item.stock),
    0,
  );
  const grouped = describeGroupedStock(
    packingVariants.map((item) => ({
      product: item,
      quantity: Math.max(0, item.stock),
    })),
  );
  const stockInfo =
    packingVariants.length === 1
      ? describeStock(product, Math.max(0, product.stock))
      : {
          packages: grouped.packages,
          perPackage: null,
          total: grouped.total,
        };
  const code = product.numeric_code || product.code;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-[#1f6f78] underline-offset-4 hover:underline"
      >
        ← Volver a resultados
      </button>

      <article className="rounded-3xl border border-[#d7e4e7] bg-white p-4 shadow-[0_12px_40px_rgba(11,29,34,0.06)] sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <ProductPhotoThumb
            src={productPhotoSrc(product)}
            alt={product.description_es}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <Badge className="bg-[#0b1d22] text-white">{code}</Badge>
            <h3 className="mt-2 font-heading text-2xl text-[#0b1d22]">
              {product.description_es}
            </h3>
          </div>
          <div
            className={`rounded-2xl px-4 py-2 text-right ${stockBadgeTone(stock)}`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide">
              {t("stock")}
            </p>
            {stockInfo.packages ? (
              <p className="font-heading text-3xl font-bold leading-none">
                {stockInfo.packages}
              </p>
            ) : null}
            {stockInfo.perPackage ? (
              <p className="mt-1 text-xs text-[#5d7479]">{stockInfo.perPackage}</p>
            ) : null}
            <p
              className={`font-heading font-bold leading-none ${
                stockInfo.packages ? "mt-1 text-2xl" : "text-4xl"
              }`}
            >
              {stockInfo.total}
            </p>
          </div>
          <Button
            type="button"
            disabled={stock <= 0}
            onClick={onWithdraw}
            className="bg-[#f0b429] text-[#1a1200] hover:bg-[#e0a61f]"
          >
            Retirar
          </Button>
        </div>
      </article>
      <PackingOptionPicker
        name="detail-packing"
        variants={packingVariants}
        selectedId={product.id}
        onSelect={onSelectVariant}
      />
      {packingVariants.length > 1 ? (
        <p className="text-sm text-[#5d7479]">
          Stock de la opción elegida: {describeStock(product).total}
        </p>
      ) : null}
    </div>
  );
}
