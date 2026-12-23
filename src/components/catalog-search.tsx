"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/types";
import { isProductSketch } from "@/lib/presentation";
import { ProductCard } from "@/components/product-card";
import { ProductEditorDialog } from "@/components/product-editor-dialog";
import { Button } from "@/components/ui/button";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_HINT,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";

type CatalogFilter = "todos" | "bocetos" | "completos";

export function CatalogSearch({
  products,
  initialQuery,
  lang,
  canEdit = false,
}: {
  products: Product[];
  initialQuery: string;
  lang: "es" | "en";
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [catalog, setCatalog] = useState(products);
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<CatalogFilter>("todos");
  const searching = productSearchReady(query);
  const pending = catalog.filter(isProductSketch).length;

  useEffect(() => {
    setCatalog(products);
  }, [products]);

  const visible = useMemo(() => {
    const byFilter = catalog.filter((product) => {
      if (filter === "bocetos") return isProductSketch(product);
      if (filter === "completos") return !isProductSketch(product);
      return true;
    });
    if (!searching) return byFilter;
    return byFilter.filter((product) => matchesProductSearch(product, query));
  }, [catalog, filter, query, searching]);

  return (
    <div className="space-y-4">
      {pending > 0 ? (
        <div className="rounded-3xl border border-[#f0d2c2] bg-[#fff7f2] p-4 text-sm text-[#0b1d22]">
          <p className="font-medium">
            {pending === 1
              ? "1 producto en boceto"
              : `${pending} productos en boceto`}
          </p>
          <p className="mt-1 text-[#5d7479]">
            El código, la descripción, la marca y el rubro ya están cargados.
            Completá el envase y la presentación. Las unidades se agregan
            después.
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={PRODUCT_SEARCH_PLACEHOLDER}
            aria-label="Buscar productos"
            className="h-10 flex-1 rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
          />
          <label className="sr-only" htmlFor="catalog-lang">
            Idioma de las etiquetas
          </label>
          <select
            id="catalog-lang"
            value={lang}
            onChange={(event) => {
              const next = event.target.value === "en" ? "en" : "es";
              const params = new URLSearchParams();
              if (query.trim()) params.set("q", query.trim());
              if (next === "en") params.set("lang", "en");
              const search = params.toString();
              window.location.search = search ? `?${search}` : "";
            }}
            className="h-10 rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
          >
            <option value="es">Etiquetas en español</option>
            <option value="en">Labels in English</option>
          </select>
          {canEdit ? (
            <Button
              type="button"
              className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
              onClick={() => setCreating(true)}
            >
              Nuevo producto
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["todos", "Todos"],
              ["bocetos", "Falta envase"],
              ["completos", "Completos"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                filter === id
                  ? "bg-[#0b1d22] text-white"
                  : "bg-[#eef6f7] text-[#0b1d22]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {!searching ? (
          <p className="text-sm text-[#5d7479]">{PRODUCT_SEARCH_HINT}</p>
        ) : (
          <p className="text-sm text-[#5d7479]">
            {visible.length} resultado{visible.length === 1 ? "" : "s"}
          </p>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
          {searching
            ? `No hay coincidencias para “${query.trim()}”.`
            : "No hay productos en este filtro."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lang={lang}
              onEdit={canEdit ? setEditing : undefined}
            />
          ))}
        </div>
      )}

      <ProductEditorDialog
        open={editing != null || creating}
        product={creating ? null : editing}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
            setCreating(false);
          }
        }}
        onSaved={(saved) => {
          setCatalog((current) =>
            current.some((item) => item.id === saved.id)
              ? current.map((item) => (item.id === saved.id ? saved : item))
              : [...current, saved],
          );
          setEditing(null);
          setCreating(false);
          router.refresh();
        }}
      />
    </div>
  );
}
