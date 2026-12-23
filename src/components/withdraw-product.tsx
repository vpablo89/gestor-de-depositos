"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import {
  describeGroupedStock,
  enteredQuantityToStock,
  formatStock,
  kgPerBox,
  quantityFieldLabel,
} from "@/lib/presentation";
import {
  occupiedPositions,
  pickupFromPositions,
  placeName,
  prioritiesAreComplete,
} from "@/lib/pickup";
import {
  validateWithdrawDestination,
  withdrawSuccessMeta,
  withdrawSuccessSummary,
  type RegisteredWithdrawMovement,
} from "@/lib/outbound";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { WithdrawConfirmDialog } from "@/components/withdraw-confirm-dialog";
import type { WithdrawCartLine } from "@/components/withdraw-add-product";
import type { WithdrawDestinationState } from "@/components/withdraw-destination-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const EMPTY_DESTINATION: WithdrawDestinationState = {
  kind: "",
  clienteNombre: "",
  comentario: "",
};

export function WithdrawProduct({
  product,
  variants = [product],
  catalog,
  user,
  onBack,
  onSelectVariant,
  onStockUpdated,
  onCompleted,
}: {
  product: Product;
  variants?: Product[];
  catalog: Product[];
  user: SessionUser;
  onBack: () => void;
  onSelectVariant?: (product: Product) => void;
  onStockUpdated: (productId: string, stock: number) => void;
  onCompleted: (summary: string) => void;
}) {
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [cart, setCart] = useState<WithdrawCartLine[]>([]);
  const [destination, setDestination] =
    useState<WithdrawDestinationState>(EMPTY_DESTINATION);

  async function loadPositions() {
    setLoading(true);
    const response = await fetch(
      `/api/positions?productId=${encodeURIComponent(product.id)}`,
    );
    const body = (await response.json()) as WarehousePosition[];
    const next = Array.isArray(body) ? body : [];
    setPositions(next);
    const occupied = next.filter((position) => position.quantity > 0);
    setDraft(
      Object.fromEntries(
        occupied.map((position) => [
          position.id,
          position.pickupPriority == null ? "" : String(position.pickupPriority),
        ]),
      ),
    );
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/positions?productId=${encodeURIComponent(product.id)}`)
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (cancelled) return;
        const next = Array.isArray(body) ? body : [];
        setPositions(next);
        const occupied = next.filter((position) => position.quantity > 0);
        setDraft(
          Object.fromEntries(
            occupied.map((position) => [
              position.id,
              position.pickupPriority == null
                ? ""
                : String(position.pickupPriority),
            ]),
          ),
        );
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("No se pudieron cargar los lugares del producto");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const packingVariants = variants.length > 0 ? variants : [product];
  const groupedStock = describeGroupedStock(
    packingVariants.map((item) => ({
      product: item,
      quantity: Math.max(0, item.stock),
    })),
  );
  const groupedTotal = packingVariants.reduce(
    (sum, item) => sum + Math.max(0, item.stock),
    0,
  );

  const occupied = useMemo(() => occupiedPositions(positions), [positions]);
  const ready = prioritiesAreComplete(occupied);
  const pickupFrom = pickupFromPositions(positions);

  async function savePriorities() {
    setError(null);
    setDone(null);
    const priorities = occupied.map((position) => ({
      locationId: position.id,
      priority: Number(draft[position.id]),
    }));
    setPending(true);
    const response = await fetch(`/api/products/${product.id}/priorities`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ priorities }),
    });
    const body = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error ?? "No se pudieron guardar las prioridades");
      return;
    }
    setDone("Prioridades guardadas. El retiro empieza por el lugar 1.");
    await loadPositions();
  }

  function stockQuantityFromInput(): number | null {
    const entered = Number(quantity);
    if (!Number.isInteger(entered) || entered < 1) {
      setError(
        kgPerBox(product) != null
          ? "La cantidad de cajas tiene que ser un entero mayor a 0"
          : "La cantidad tiene que ser un entero mayor a 0",
      );
      return null;
    }
    const amount = enteredQuantityToStock(product, entered);
    if (!Number.isInteger(amount) || amount < 1) {
      setError("El total retirado tiene que ser un número entero");
      return null;
    }
    return amount;
  }

  function requestWithdraw() {
    if (!pickupFrom) return;
    const amount = stockQuantityFromInput();
    if (amount == null) return;
    if (amount > pickupFrom.quantity) {
      setError("No hay tanta cantidad en el lugar de retiro");
      return;
    }
    setError(null);
    setDone(null);
    setConfirmError(null);
    setDestination(EMPTY_DESTINATION);
    setCart([
      {
        product,
        locationId: pickupFrom.id,
        locationLabel: placeName(pickupFrom),
        locationQuantity: pickupFrom.quantity,
        enteredQuantity: Number(quantity),
        stockQuantity: amount,
      },
    ]);
    setConfirmOpen(true);
  }

  async function withdraw() {
    if (cart.length === 0) return;
    const destinationError = destination.kind
      ? validateWithdrawDestination({
          outbound_kind: destination.kind,
          cliente_nombre: destination.clienteNombre,
          movimiento_comentario: destination.comentario,
        })
      : "Seleccioná el destino de la mercadería retirada";
    if (destinationError) {
      setConfirmError(destinationError);
      return;
    }
    setPending(true);
    setError(null);
    setDone(null);
    setConfirmError(null);
    const response = await fetch("/api/movements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        movement_type: "salida",
        outbound_kind: destination.kind,
        cliente_nombre: destination.clienteNombre,
        movimiento_comentario:
          destination.kind === "otro" ? destination.comentario.trim() : "",
        items: cart.map((line) => ({
          product_id: line.product.id,
          quantity: line.stockQuantity,
          location_id: line.locationId,
          location_label: line.locationLabel,
        })),
      }),
    });
    const body = (await response.json()) as {
      error?: string;
      movements?: RegisteredWithdrawMovement[];
    };
    setPending(false);
    if (!response.ok) {
      setConfirmError(body.error ?? "No se pudo registrar el retiro");
      return;
    }
    setConfirmOpen(false);
    for (const line of cart) {
      onStockUpdated(line.product.id, line.product.stock - line.stockQuantity);
    }
    const summary = withdrawSuccessSummary(
      cart,
      destination,
      withdrawSuccessMeta(body.movements, user.name),
    );
    setQuantity("1");
    setCart([]);
    setDestination(EMPTY_DESTINATION);
    setError(null);
    setConfirmError(null);
    setDone(null);
    onCompleted(summary);
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-[#1f6f78] underline-offset-4 hover:underline"
      >
        ← Volver a resultados
      </button>
      <article className="rounded-3xl border border-[#d7e4e7] bg-white p-5 shadow-[0_12px_40px_rgba(11,29,34,0.06)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Badge className="bg-[#0b1d22] text-white">
              {product.numeric_code}
            </Badge>
            <h3 className="mt-2 font-heading text-2xl text-[#0b1d22]">
              {product.description_es}
            </h3>
            <p className="text-sm text-[#5d7479]">
              {product.brand || "Sin marca"} · {product.category || "Sin categoría"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#eef6f7] px-4 py-2 text-right">
            <p className="text-xs uppercase tracking-wide text-[#5d7479]">
              Stock
            </p>
            <p
              className={`font-heading text-3xl ${
                groupedTotal > 0 ? "text-[#1b7f3a]" : "text-[#c62828]"
              }`}
            >
              {packingVariants.length > 1
                ? groupedStock.total
                : formatStock(product, Math.max(0, product.stock))}
            </p>
            {packingVariants.length > 1 && groupedStock.packages ? (
              <p className="text-sm text-[#1f6f78]">{groupedStock.packages}</p>
            ) : null}
          </div>
        </div>
      </article>

      <PackingOptionPicker
        name="withdraw-packing"
        variants={packingVariants}
        selectedId={product.id}
        onSelect={(next) => {
          setQuantity("1");
          setError(null);
          setDone(null);
          onSelectVariant?.(next);
        }}
      />

      {loading ? (
        <p className="text-sm text-[#5d7479]">Buscando lugares del depósito…</p>
      ) : occupied.length === 0 ? (
        <p className="rounded-3xl border border-[#d7e4e7] bg-white p-5 text-sm text-[#5d7479]">
          Este producto no está asignado a un rack, una estantería ni la playa.
        </p>
      ) : (
        <section className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5">
          <div>
            <h3 className="font-heading text-xl text-[#0b1d22]">
              Dónde está
            </h3>
            <p className="mt-1 text-sm text-[#5d7479]">
              {occupied.length === 1
                ? "Hay un solo lugar. El retiro sale de ahí."
                : "Está en más de un lugar. Asigná un número entero desde 1. El 1 indica de dónde se retira primero."}
            </p>
          </div>
          <ul className="space-y-2">
            {occupied.map((position) => (
              <li
                key={position.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d7e4e7] px-3 py-2"
              >
                <div>
                  <p className="font-medium text-[#0b1d22]">{placeName(position)}</p>
                  <p className="text-sm text-[#1f6f78]">
                    {formatStock(product, position.quantity)} en este lugar
                    {position.pickupPriority != null
                      ? ` · prioridad ${position.pickupPriority}`
                      : ""}
                  </p>
                </div>
                {occupied.length > 1 ? (
                  <div className="w-24">
                    <Label htmlFor={`priority-${position.id}`}>Prioridad</Label>
                    <Input
                      id={`priority-${position.id}`}
                      inputMode="numeric"
                      value={draft[position.id] ?? ""}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          [position.id]: event.target.value,
                        }))
                      }
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {occupied.length > 1 ? (
            <Button type="button" disabled={pending} onClick={savePriorities}>
              Guardar prioridades
            </Button>
          ) : null}
          {ready && pickupFrom && canWrite(user.role) ? (
            <div className="space-y-3 border-t border-[#e7eff1] pt-4">
              <p className="text-sm text-[#0b1d22]">
                Retirar desde{" "}
                <span className="font-medium">{placeName(pickupFrom)}</span>
                {pickupFrom.pickupPriority != null
                  ? " (prioridad 1)"
                  : ""}
                .
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <Label htmlFor="withdraw-qty">
                    {quantityFieldLabel(product, "retirar")}
                  </Label>
                  <Input
                    id="withdraw-qty"
                    inputMode="numeric"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="w-28"
                  />
                  {kgPerBox(product) != null ? (
                    <p className="mt-1 text-xs text-[#5d7479]">
                      Cada caja trae {kgPerBox(product)} kg
                    </p>
                  ) : product.content_amount != null ? (
                    <p className="mt-1 text-xs text-[#5d7479]">
                      Cada caja trae {product.content_amount}{" "}
                      {product.content_unit === "unidades"
                        ? "unidades"
                        : product.content_unit === "litros"
                          ? "litros"
                          : ""}
                    </p>
                  ) : null}
                </div>
                <Button type="button" disabled={pending} onClick={requestWithdraw}>
                  Registrar retiro
                </Button>
              </div>
            </div>
          ) : null}
          {ready && pickupFrom && !canWrite(user.role) ? (
            <p className="text-sm text-[#5d7479]">
              Tu rol ({ROLE_LABELS[user.role]}) puede ver el lugar, pero no
              registrar el retiro.
            </p>
          ) : null}
          {!ready ? (
            <p className="text-sm text-[#c45c26]">
              Antes de retirar, asigná la prioridad de cada lugar.
            </p>
          ) : null}
        </section>
      )}
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      {done ? <p className="text-sm text-[#1f6f78]">{done}</p> : null}
      <WithdrawConfirmDialog
        open={confirmOpen}
        pending={pending}
        lines={cart}
        catalog={catalog}
        destination={destination}
        error={confirmError}
        onDestinationChange={setDestination}
        onAddLine={(line) =>
          setCart((current) =>
            current.some((item) => item.product.id === line.product.id)
              ? current
              : [...current, line],
          )
        }
        onRemoveLine={(productId) =>
          setCart((current) =>
            current.filter((item) => item.product.id !== productId),
          )
        }
        onConfirm={() => void withdraw()}
        onOpenChange={setConfirmOpen}
      />
    </div>
  );
}
