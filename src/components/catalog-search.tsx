"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/lib/types";
import { ProductCard } from "@/components/product-card";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_HINT,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";

export function CatalogSearch({
  products,
  initialQuery,
  lang,
}: {
  products: Product[];
  initialQuery: string;
  lang: "es" | "en";
}) {
  const [query, setQuery] = useState(initialQuery);
  const searching = productSearchReady(query);
  const visible = useMemo(() => {
    if (!searching) return products;
    return products.filter((product) => matchesProductSearch(product, query));
  }, [products, query, searching]);

  return (
    <div className="space-y-4">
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
        </div>
        {!searching ? (
          <p className="text-sm text-[#5d7479]">
            {PRODUCT_SEARCH_HINT}
          </p>
        ) : (
          <p className="text-sm text-[#5d7479]">
            {visible.length} resultado{visible.length === 1 ? "" : "s"}
          </p>
        )}
      </div>

      {searching && visible.length === 0 ? (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
          No hay coincidencias para “{query.trim()}”.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((product) => (
            <ProductCard key={product.id} product={product} lang={lang} />
          ))}
        </div>
      )}
    </div>
  );
}
