"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import {
  enteredQuantityToStock,
  catalogProductKey,
  formatPresentation,
  formatStock,
  groupCatalogProducts,
  isProductSketch,
  kgPerBox,
  productChoiceLabel,
  quantityFieldLabel,
} from "@/lib/presentation";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { MovementConfirmDialog } from "@/components/movement-confirm-dialog";
import { NewProductDialog } from "@/components/new-product-dialog";
import { ProductEditorDialog } from "@/components/product-editor-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";

function placeName(position: WarehousePosition, product?: Product | null) {
  const stock =
    position.quantity > 0
      ? ` · ${product ? formatStock(product, position.quantity) : `${position.quantity} u.`}`
      : "";
  return `${position.group} · ${position.label}${stock}`;
}

export function RegisterOperationForm({
  products,
  user,
  onStockChange,
  onProductCreated,
}: {
  products: Product[];
  user: SessionUser;
  onStockChange?: (productId: string, nextStock: number) => void;
  onProductCreated?: (product: Product) => void;
}) {
  const [kind, setKind] = useState<"ingreso" | "interno">("ingreso");
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [quantity, setQuantity] = useState("1");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [newPallet, setNewPallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [createdProducts, setCreatedProducts] = useState<Product[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [completingSketch, setCompletingSketch] = useState(false);

  const catalog = useMemo(() => {
    const known = new Set(products.map((item) => item.id));
    const merged = [
      ...createdProducts.filter((item) => !known.has(item.id)),
      ...products,
    ];
    const overrides = new Map(createdProducts.map((item) => [item.id, item]));
    return merged.map((item) => overrides.get(item.id) ?? item);
  }, [createdProducts, products]);
  const matches = useMemo(() => {
    if (!productSearchReady(query)) return [];
    return catalog.filter((product) => matchesProductSearch(product, query));
  }, [catalog, query]);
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
        catalog.filter((item) => catalogProductKey(item) === key),
      )[0] ?? [product]
    );
  }, [catalog, product]);
  const occupied = positions.filter((position) => position.quantity > 0);

  useEffect(() => {
    if (!productId) {
      setPositions([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/positions?productId=${encodeURIComponent(productId)}`)
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (!cancelled) setPositions(Array.isArray(body) ? body : []);
      })
      .catch(() => {
        if (!cancelled) setPositions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  function chooseProduct(next: Product) {
    setProductId(next.id);
    setQuery(next.description_es);
    setFromId("");
    setToId("");
    setDone(null);
    setError(null);
  }

  function locationName(id: string) {
    const pallet = newPallet.trim();
    if (pallet && id === `playa:${pallet}`) {
      return `Playa · Pallet ${pallet}`;
    }
    const position = positions.find((item) => item.id === id);
    return position ? placeName(position, product) : id;
  }

  function requestSubmit() {
    if (!product) {
      setError("Elegí un producto");
      return;
    }
    if (isProductSketch(product)) {
      setError(
        "Completá el envase y la presentación del producto antes de cargar unidades.",
      );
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
      setError("El total tiene que ser un número entero");
      return;
    }
    const pallet = newPallet.trim();
    const destination = pallet ? `playa:${pallet}` : toId;
    if (!destination) {
      setError("Elegí el lugar de destino");
      return;
    }
    if (kind === "interno" && !fromId) {
      setError("Elegí el lugar de origen");
      return;
    }
    setError(null);
    setDone(null);
    setConfirmOpen(true);
  }

  async function submit() {
    if (!product) return;
    const entered = Number(quantity);
    if (!Number.isInteger(entered) || entered < 1) return;
    const amount = enteredQuantityToStock(product, entered);
    if (!Number.isInteger(amount) || amount < 1) return;
    const pallet = newPallet.trim();
    const destination = pallet ? `playa:${pallet}` : toId;
    if (!destination) return;
    if (kind === "interno" && !fromId) return;
    setPending(true);
    setError(null);
    setDone(null);
    const response = await fetch("/api/movements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        kind === "ingreso"
          ? {
              movement_type: "entrada",
              product_id: product.id,
              quantity: amount,
              location_id: destination,
              inbound_kind: "otro",
              movimiento_comentario: "Ingreso desde el menú rápido",
            }
          : {
              movement_type: "interno",
              product_id: product.id,
              quantity: amount,
              from_location_id: fromId,
              to_location_id: destination,
            },
      ),
    });
    const body = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setConfirmOpen(false);
      setError(body.error ?? "No se pudo registrar");
      return;
    }
    setConfirmOpen(false);
    if (kind === "ingreso") {
      onStockChange?.(product.id, product.stock + amount);
    }
    setDone(
      kind === "ingreso"
        ? "Ingreso registrado."
        : "Movimiento interno registrado.",
    );
    setQuantity("1");
    setNewPallet("");
    const refreshed = await fetch(
      `/api/positions?productId=${encodeURIComponent(product.id)}`,
    );
    const next = (await refreshed.json()) as WarehousePosition[];
    setPositions(Array.isArray(next) ? next : []);
  }

  if (!canWrite(user.role)) {
    return (
      <p className="rounded-3xl border border-[#d7e4e7] bg-white p-5 text-sm text-[#5d7479]">
        Tu rol ({ROLE_LABELS[user.role]}) no puede registrar movimientos.
      </p>
    );
  }

  return (
    <section className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5">
      <div>
        <h2 className="font-heading text-xl text-[#0b1d22]">
          Registrar entradas / movimientos internos
        </h2>
        <p className="mt-1 text-sm text-[#5d7479]">
          Un ingreso suma stock en un lugar. Un movimiento interno lo pasa
          entre racks, playa y estanterías.
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Tipo de operación</legend>
        {(
          [
            ["ingreso", "Ingreso"],
            ["interno", "Movimiento interno"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
              kind === value
                ? "bg-[#0b1d22] text-white"
                : "bg-[#eef6f7] text-[#0b1d22]"
            }`}
          >
            <input
              type="radio"
              name="operation-kind"
              className="sr-only"
              checked={kind === value}
              onChange={() => {
                setKind(value);
                setDone(null);
                setError(null);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="relative">
        <Label htmlFor="register-product">Producto</Label>
        <Input
          id="register-product"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setProductId("");
          }}
          placeholder={PRODUCT_SEARCH_PLACEHOLDER}
        />
        {productId === "" && productSearchReady(query) && groupedMatches.length === 0 ? (
          <p className="mt-1 text-sm text-[#5d7479]">
            No hay coincidencias para “{query.trim()}”.
          </p>
        ) : null}
        {product && formatPresentation(product) ? (
          <p className="mt-1 text-sm text-[#5d7479]">
            {formatPresentation(product)}
          </p>
        ) : null}
        {product && isProductSketch(product) ? (
          <div className="mt-2 space-y-3 rounded-2xl bg-[#fff7f2] p-3">
            <p className="text-sm text-[#c45c26]">
              Este producto todavía es un boceto. Completá el envase y la
              presentación antes de cargar unidades.
            </p>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setCompletingSketch(true)}
            >
              Completar envase y presentación
            </Button>
          </div>
        ) : null}
        {product ? (
          <div className="mt-2">
            <PackingOptionPicker
              name="register-packing"
              variants={packingVariants}
              selectedId={product.id}
              onSelect={chooseProduct}
            />
          </div>
        ) : null}
        {kind === "ingreso" && productId === "" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setCreateOpen(true)}
          >
            Agregar producto
          </Button>
        ) : null}
        {productId === "" && groupedMatches.length > 0 ? (
          <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-2xl border border-[#d7e4e7] bg-white shadow-lg">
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
      <div className="w-40">
        <Label htmlFor="register-qty">
          {product
            ? quantityFieldLabel(
                product,
                kind === "ingreso" ? "ingresar" : "mover",
              )
            : "Cantidad"}
        </Label>
        <Input
          id="register-qty"
          inputMode="numeric"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
        {product && kgPerBox(product) != null ? (
          <p className="mt-1 text-xs text-[#5d7479]">
            Cada caja trae {kgPerBox(product)} kg
          </p>
        ) : null}
      </div>
      {kind === "interno" ? (
        <div>
          <Label htmlFor="register-from">Origen</Label>
          <select
            id="register-from"
            value={fromId}
            onChange={(event) => setFromId(event.target.value)}
            className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
          >
            <option value="">Elegí un lugar con stock</option>
            {occupied.map((position) => (
              <option key={position.id} value={position.id}>
                {placeName(position, product)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div>
        <Label htmlFor="register-to">
          {kind === "ingreso" ? "Lugar del ingreso" : "Destino"}
        </Label>
        <select
          id="register-to"
          value={toId}
          onChange={(event) => setToId(event.target.value)}
          className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
        >
          <option value="">Elegí rack, estantería o playa</option>
            {positions.map((position) => (
              <option key={position.id} value={position.id}>
                {placeName(position, product)}
              </option>
            ))}
        </select>
      </div>
      <div>
        <Label htmlFor="register-pallet">Pallet nuevo de playa</Label>
        <Input
          id="register-pallet"
          inputMode="numeric"
          value={newPallet}
          onChange={(event) => setNewPallet(event.target.value)}
        />
      </div>
      <Button type="button" disabled={pending} onClick={requestSubmit}>
        Registrar
      </Button>
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      {done ? <p className="text-sm text-[#1f6f78]">{done}</p> : null}
      {product ? (
        <MovementConfirmDialog
          open={confirmOpen}
          title={
            kind === "ingreso" ? "Confirmar ingreso" : "Confirmar movimiento interno"
          }
          pending={pending}
          onOpenChange={setConfirmOpen}
          onConfirm={submit}
          lines={[
            {
              label: "Tipo",
              value: kind === "ingreso" ? "Ingreso" : "Movimiento interno",
            },
            {
              label: "Producto",
              value: productChoiceLabel(product),
            },
            {
              label: "Cantidad",
              value: formatStock(
                product,
                enteredQuantityToStock(product, Number(quantity) || 0),
              ),
            },
            ...(kind === "interno"
              ? [{ label: "Origen", value: locationName(fromId) }]
              : []),
            {
              label: "Destino",
              value: locationName(
                newPallet.trim() ? `playa:${newPallet.trim()}` : toId,
              ),
            },
          ]}
        />
      ) : null}
      <NewProductDialog
        open={createOpen}
        initialName={productSearchReady(query) ? query.trim() : ""}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setCreatedProducts((current) => [created, ...current]);
          onProductCreated?.(created);
          chooseProduct(created);
        }}
      />
      <ProductEditorDialog
        open={completingSketch}
        product={product}
        onOpenChange={setCompletingSketch}
        onSaved={(saved) => {
          setCreatedProducts((current) => [
            saved,
            ...current.filter((item) => item.id !== saved.id),
          ]);
          onProductCreated?.(saved);
          chooseProduct(saved);
          setCompletingSketch(false);
        }}
      />
    </section>
  );
}
