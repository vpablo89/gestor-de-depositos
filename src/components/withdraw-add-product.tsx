"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product, WarehousePosition } from "@/lib/types";
import {
  catalogProductKey,
  enteredQuantityToStock,
  formatPresentation,
  formatStock,
  groupCatalogProducts,
  kgPerBox,
  productChoiceLabel,
  quantityFieldLabel,
} from "@/lib/presentation";
import {
  occupiedPositions,
  pickupFromPositions,
  placeName,
  prioritiesAreComplete,
} from "@/lib/pickup";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_HINT,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type WithdrawCartLine = {
  product: Product;
  locationId: string;
  locationLabel: string;
  locationQuantity: number;
  enteredQuantity: number;
  stockQuantity: number;
};

export function WithdrawAddProduct({
  catalog,
  excludedIds,
  onAdd,
  onCancel,
}: {
  catalog: Product[];
  excludedIds: string[];
  onAdd: (line: WithdrawCartLine) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);

  const matches = useMemo(() => {
    if (!productSearchReady(query)) return [];
    return catalog.filter(
      (product) =>
        product.stock > 0 &&
        !excludedIds.includes(product.id) &&
        matchesProductSearch(product, query),
    );
  }, [catalog, excludedIds, query]);
  const groupedMatches = useMemo(
    () => groupCatalogProducts(matches).slice(0, 8),
    [matches],
  );
  const product = catalog.find((item) => item.id === productId) ?? null;
  const packingVariants = useMemo(() => {
    if (!product) return [];
    const key = catalogProductKey(product);
    return (
      groupCatalogProducts(
        catalog.filter(
          (item) =>
            catalogProductKey(item) === key &&
            item.stock > 0 &&
            !excludedIds.includes(item.id),
        ),
      )[0] ?? [product]
    );
  }, [catalog, excludedIds, product]);
  const occupied = occupiedPositions(positions);
  const ready = prioritiesAreComplete(occupied);
  const pickupFrom = pickupFromPositions(positions);

  useEffect(() => {
    if (!productId) {
      setPositions([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/positions?productId=${encodeURIComponent(productId)}`)
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (cancelled) return;
        setPositions(Array.isArray(body) ? body : []);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("No se pudieron cargar los lugares del producto");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  function chooseProduct(next: Product) {
    setProductId(next.id);
    setQuery(next.description_es);
    setQuantity("1");
    setError(null);
  }

  function addLine() {
    if (!product) {
      setError("Elegí un producto");
      return;
    }
    if (!ready || !pickupFrom) {
      setError("Este producto necesita prioridad de retiro en cada lugar");
      return;
    }
    const entered = Number(quantity);
    if (!Number.isInteger(entered) || entered < 1) {
      setError(
        kgPerBox(product) != null
          ? "La cantidad de cajas tiene que ser un entero mayor a 0"
          : "La cantidad tiene que ser un entero mayor a 0",
      );
      return;
    }
    const amount = enteredQuantityToStock(product, entered);
    if (!Number.isInteger(amount) || amount < 1) {
      setError("El total retirado tiene que ser un número entero");
      return;
    }
    if (amount > pickupFrom.quantity) {
      setError("No hay tanta cantidad en el lugar de retiro");
      return;
    }
    onAdd({
      product,
      locationId: pickupFrom.id,
      locationLabel: placeName(pickupFrom),
      locationQuantity: pickupFrom.quantity,
      enteredQuantity: entered,
      stockQuantity: amount,
    });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#d7e4e7] bg-[#f7fbfc] p-3">
      <div>
        <p className="text-sm font-medium text-[#0b1d22]">Agregar producto</p>
        <p className="text-xs text-[#5d7479]">
          Buscá otro producto con stock para retirarlo en el mismo movimiento.
        </p>
      </div>
      <div className="relative">
        <Label htmlFor="withdraw-add-product">Producto</Label>
        <Input
          id="withdraw-add-product"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setProductId("");
            setError(null);
          }}
          placeholder={PRODUCT_SEARCH_PLACEHOLDER}
        />
        {productId === "" && !productSearchReady(query) ? (
          <p className="mt-1 text-xs text-[#5d7479]">{PRODUCT_SEARCH_HINT}</p>
        ) : null}
        {productId === "" &&
        productSearchReady(query) &&
        groupedMatches.length === 0 ? (
          <p className="mt-1 text-xs text-[#5d7479]">
            No hay coincidencias con stock para “{query.trim()}”.
          </p>
        ) : null}
        {productId === "" && groupedMatches.length > 0 ? (
          <ul className="mt-1 max-h-40 overflow-auto rounded-2xl border border-[#d7e4e7] bg-white">
            {groupedMatches.map((group) => {
              const item = group[0];
              if (!item) return null;
              return (
                <li key={group.map((entry) => entry.id).join("-")}>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[#eef6f7]"
                    onClick={() => chooseProduct(item)}
                  >
                    {item.description_es}
                    <span className="mt-0.5 block text-xs text-[#5d7479]">
                      {item.numeric_code}
                      {group.length > 1
                        ? ` · ${group.length} opciones de caja`
                        : ` · stock ${item.stock}${
                            formatPresentation(item)
                              ? ` · ${formatPresentation(item)}`
                              : ""
                          }`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      {product ? (
        <>
          <p className="text-sm text-[#0b1d22]">{productChoiceLabel(product)}</p>
          <PackingOptionPicker
            name="withdraw-add-packing"
            variants={packingVariants}
            selectedId={product.id}
            onSelect={chooseProduct}
          />
          {loading ? (
            <p className="text-xs text-[#5d7479]">Buscando lugares…</p>
          ) : pickupFrom && ready ? (
            <p className="text-xs text-[#1f6f78]">
              Se retira desde {placeName(pickupFrom)} ·{" "}
              {formatStock(product, pickupFrom.quantity)} en ese lugar
            </p>
          ) : (
            <p className="text-xs text-[#c45c26]">
              Este producto está en más de un lugar y todavía no tiene
              prioridades de retiro.
            </p>
          )}
          <div className="w-32">
            <Label htmlFor="withdraw-add-qty">
              {quantityFieldLabel(product, "retirar")}
            </Label>
            <Input
              id="withdraw-add-qty"
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
        </>
      ) : null}
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={addLine} disabled={!product || loading}>
          Sumar al retiro
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
