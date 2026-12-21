import type { Product } from "@/lib/types";

export const MIN_PRODUCT_SEARCH = 2;

export const PRODUCT_SEARCH_HINT =
  "Escribí al menos 2 caracteres para buscar por código, nombre, marca o categoría. El espacio o * encadenan claves: electrodo platea y elec*con*6010 encuentran productos con esas partes.";

export const PRODUCT_SEARCH_PLACEHOLDER =
  "Código o texto, electrodo platea o elec*con*6010 (mín. 2 caracteres)";

export function productSearchReady(query: string): boolean {
  return query.trim().length >= MIN_PRODUCT_SEARCH;
}

function searchParts(query: string): string[] {
  return query
    .split(/[\s*]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function matchesSearchQuery(haystack: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_PRODUCT_SEARCH) return false;
  const text = haystack.toLowerCase();
  const parts = searchParts(q);
  if (parts.length === 0) return false;
  return parts.every((part) => text.includes(part));
}

export function productSearchHaystack(product: Product): string {
  return [
    product.numeric_code,
    product.code,
    product.description_es,
    product.description_en,
    product.detail,
    product.brand,
    product.category,
    product.electrode_type,
    product.electrode_diameter == null ? "" : String(product.electrode_diameter),
    product.content_amount == null ? "" : String(product.content_amount),
  ].join(" ");
}

export function matchesProductSearch(product: Product, query: string): boolean {
  return matchesSearchQuery(productSearchHaystack(product), query);
}
