"use client";

import type { Product } from "@/lib/types";
import { formatStock } from "@/lib/presentation";

export function PackingOptionPicker({
  variants,
  selectedId,
  onSelect,
  name,
}: {
  variants: Product[];
  selectedId: string;
  onSelect: (product: Product) => void;
  name: string;
}) {
  if (variants.length < 2) return null;

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-[#0b1d22]">
        Hay cajas con distintas cantidades. Elegí una opción.
      </legend>
      <div className="space-y-2">
        {variants.map((product) => {
          const checked = product.id === selectedId;
          return (
            <label
              key={product.id}
              className={[
                "flex cursor-pointer items-start gap-3 rounded-2xl border px-3 py-2 text-sm",
                checked
                  ? "border-[#1f6f78] bg-[#eef6f7] text-[#0b1d22]"
                  : "border-[#d7e4e7] bg-white text-[#0b1d22]",
              ].join(" ")}
            >
              <input
                type="radio"
                name={name}
                className="mt-1"
                checked={checked}
                onChange={() => onSelect(product)}
              />
              <span>
                <span className="block font-medium">
                  {formatStock(product, Math.max(0, product.stock))}
                </span>
                {product.stock <= 0 ? (
                  <span className="text-xs text-[#5d7479]">Sin stock</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
