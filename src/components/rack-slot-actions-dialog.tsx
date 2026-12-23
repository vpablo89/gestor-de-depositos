"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product, SlotOccupancy, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import {
  enteredQuantityToStock,
  formatStock,
  kgPerBox,
  productChoiceLabel,
  quantityFieldLabel,
} from "@/lib/presentation";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { canWrite } from "@/lib/roles";
import { levelLabel } from "@/lib/labels";
import { MovementConfirmDialog } from "@/components/movement-confirm-dialog";
import { WithdrawConfirmDialog } from "@/components/withdraw-confirm-dialog";
import type { WithdrawCartLine } from "@/components/withdraw-add-product";
import type { WithdrawDestinationState } from "@/components/withdraw-destination-fields";
import {
  validateWithdrawDestination,
  withdrawSuccessMeta,
  withdrawSuccessSummary,
  type RegisteredWithdrawMovement,
} from "@/lib/outbound";
import { rackContentsSummary } from "@/components/rack-move-all-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type RackSlotAction = "retirar" | "mover";

const EMPTY_DESTINATION: WithdrawDestinationState = {
  kind: "",
  clienteNombre: "",
  comentario: "",
};

function placeName(position: WarehousePosition) {
  return `${position.group} · ${position.label}`;
}

function recommendedRack(positions: WarehousePosition[]) {
  const racks = positions.filter(
    (position) => position.kind === "rack" && position.quantity > 0,
  );
  if (racks.length === 0) return null;
  const ranked = racks.filter((position) => position.pickupPriority != null);
  if (ranked.length > 0) {
    return [...ranked].sort(
      (left, right) =>
        Number(left.pickupPriority) - Number(right.pickupPriority) ||
        placeName(left).localeCompare(placeName(right)),
    )[0];
  }
  return [...racks].sort((left, right) =>
    placeName(left).localeCompare(placeName(right)),
  )[0];
}

export function RackSlotActionsDialog({
  open,
  action,
  slot,
  product,
  quantityOnSlot,
  variants = [],
  products,
  rackId,
  rackName,
  occupancy,
  user,
  onOpenChange,
  onSelectVariant,
  onWithdrawn,
}: {
  open: boolean;
  action: RackSlotAction | null;
  slot: SlotOccupancy | null;
  product: Product | null;
  quantityOnSlot: number;
  variants?: Array<{ product: Product; quantity: number }>;
  products: Product[];
  rackId: string;
  rackName: string;
  occupancy: SlotOccupancy[];
  user: SessionUser;
  onOpenChange: (open: boolean) => void;
  onSelectVariant?: (item: { product: Product; quantity: number }) => void;
  onWithdrawn?: (summary: string) => void;
}) {
  const router = useRouter();
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [destination, setDestination] =
    useState<WithdrawDestinationState>(EMPTY_DESTINATION);
  const [cart, setCart] = useState<WithdrawCartLine[]>([]);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [toId, setToId] = useState("");
  const [newPallet, setNewPallet] = useState("");
  const [moveAll, setMoveAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const rackContents = useMemo(
    () => rackContentsSummary(occupancy),
    [occupancy],
  );

  const locationId = slot ? `rack:${slot.slot.id}` : "";
  const locationLabel = slot
    ? `${rackName} · P${slot.slot.position} · ${levelLabel(slot.slot.level)}`
    : rackName;

  useEffect(() => {
    if (!open) {
      setQuantity("1");
      setDestination(EMPTY_DESTINATION);
      setCart([]);
      setConfirmError(null);
      setToId("");
      setNewPallet("");
      setMoveAll(false);
      setError(null);
      setConfirmOpen(false);
      setPositions([]);
      return;
    }
    if (!product && !moveAll) return;
    let cancelled = false;
    setLoading(true);
    const positionsUrl = moveAll
      ? "/api/positions"
      : `/api/positions?productId=${encodeURIComponent(product?.id ?? "")}`;
    fetch(positionsUrl)
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (!cancelled) {
          setPositions(Array.isArray(body) ? body : []);
          setLoading(false);
        }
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
  }, [open, product, moveAll]);

  const occupiedRacks = useMemo(
    () =>
      positions.filter(
        (position) => position.kind === "rack" && position.quantity > 0,
      ),
    [positions],
  );
  const pickupFrom = recommendedRack(positions);
  const destinations = useMemo(
    () => positions.filter((position) => position.id !== locationId),
    [positions, locationId],
  );
  const destinationId = newPallet.trim()
    ? `playa:${newPallet.trim()}`
    : toId;
  const destinationLabel = newPallet.trim()
    ? `Playa · Pallet ${newPallet.trim()}`
    : destinations.find((position) => position.id === toId)
      ? placeName(destinations.find((position) => position.id === toId)!)
      : "";

  if (!canWrite(user.role) || !action || !product || !slot) return null;

  function stockQuantityFromInput(): number | null {
    if (!product) return null;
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
      setError("El total tiene que ser un número entero");
      return null;
    }
    return amount;
  }

  function requestSubmit() {
    if (action === "mover" && moveAll) {
      if (rackContents.length === 0) {
        setError("El rack no tiene productos para mover");
        return;
      }
      if (newPallet.trim() && !/^\d{1,12}$/.test(newPallet.trim())) {
        setError("El pallet de playa tiene que ser un número");
        return;
      }
      if (!destinationId) {
        setError("Elegí el sector de destino");
        return;
      }
      setError(null);
      setConfirmOpen(true);
      return;
    }
    const amount = stockQuantityFromInput();
    if (amount == null) return;
    if (amount > quantityOnSlot) {
      setError("No hay tanta cantidad en este pallet");
      return;
    }
    if (action === "retirar") {
      if (!product || !slot) return;
      setError(null);
      setConfirmError(null);
      setDestination(EMPTY_DESTINATION);
      setCart([
        {
          product,
          locationId,
          locationLabel,
          locationQuantity: quantityOnSlot,
          enteredQuantity: Number(quantity),
          stockQuantity: amount,
        },
      ]);
      setConfirmOpen(true);
      return;
    }
    if (action === "mover") {
      if (newPallet.trim() && !/^\d{1,12}$/.test(newPallet.trim())) {
        setError("El pallet de playa tiene que ser un número");
        return;
      }
      if (!destinationId) {
        setError("Elegí el sector de destino");
        return;
      }
      if (destinationId === locationId) {
        setError("El destino tiene que ser otro sector");
        return;
      }
    }
    setError(null);
    setConfirmOpen(true);
  }

  async function submit() {
    if (action === "retirar") {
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
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        movements?: RegisteredWithdrawMovement[];
      };
      setPending(false);
      if (!response.ok) {
        setConfirmError(body.error ?? "No se pudo registrar el retiro");
        return;
      }
      const summary = withdrawSuccessSummary(
        cart,
        destination,
        withdrawSuccessMeta(body.movements, user.name),
      );
      setQuantity("1");
      setCart([]);
      setDestination(EMPTY_DESTINATION);
      setConfirmError(null);
      setError(null);
      setConfirmOpen(false);
      onOpenChange(false);
      onWithdrawn?.(summary);
      router.refresh();
      return;
    }
    if (!product || !slot) return;
    if (action === "mover" && moveAll) {
      setPending(true);
      setError(null);
      const response = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          movement_type: "interno",
          move_all_rack: true,
          rack_id: rackId,
          to_location_id: destinationId,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      setPending(false);
      if (!response.ok) {
        setConfirmOpen(false);
        setError(body.error ?? "No se pudo mover el rack");
        return;
      }
      setConfirmOpen(false);
      onOpenChange(false);
      router.refresh();
      return;
    }
    const amount = stockQuantityFromInput();
    if (amount == null) return;
    setPending(true);
    setError(null);
    const response = await fetch("/api/movements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        movement_type: "interno",
        product_id: product.id,
        quantity: amount,
        from_location_id: locationId,
        to_location_id: destinationId,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setConfirmOpen(false);
      setError(body.error ?? "No se pudo mover el producto");
      return;
    }
    setConfirmOpen(false);
    onOpenChange(false);
    router.refresh();
  }

  const multiRack = occupiedRacks.length > 1 && pickupFrom;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {action === "retirar"
                ? "Retirar producto"
                : moveAll
                  ? "Mover todo"
                  : "Mover producto"}
            </DialogTitle>
            <DialogDescription>
              {moveAll
                ? `Mueve todo lo que contiene ${rackName} al lugar que indiques.`
                : productChoiceLabel(product)}
            </DialogDescription>
          </DialogHeader>

          {moveAll ? (
            <ul className="max-h-40 space-y-2 overflow-y-auto rounded-2xl bg-[#f7fbfc] px-3 py-3">
              {rackContents.map((item) => (
                <li key={item.key} className="text-sm text-[#0b1d22]">
                  <p className="font-medium">{item.label}</p>
                  <p className="text-xs text-[#5d7479]">
                    {item.position} · {item.stock}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#1f6f78]">
              En este pallet: {formatStock(product, quantityOnSlot)}
            </p>
          )}

          {moveAll || !product ? null : (
            <PackingOptionPicker
              name="rack-packing"
              variants={variants.map((item) => ({
                ...item.product,
                stock: item.quantity,
              }))}
              selectedId={product.id}
              onSelect={(next) => {
                const match = variants.find((item) => item.product.id === next.id);
                if (!match) return;
                setQuantity("1");
                setError(null);
                onSelectVariant?.(match);
              }}
            />
          )}

          {loading ? (
            <p className="text-sm text-[#5d7479]">Buscando lugares del producto…</p>
          ) : null}

          {action === "retirar" && multiRack && pickupFrom ? (
            <div className="rounded-2xl border border-[#f0b429]/40 bg-[#fff8e8] px-3 py-3 text-sm text-[#0b1d22]">
              <p className="font-medium">
                Este producto ocupa más de un rack. Debe retirar desde{" "}
                {placeName(pickupFrom)}.
              </p>
              {pickupFrom.id !== locationId ? (
                <p className="mt-1 text-[#5d7479]">
                  Esta posición es {locationLabel}. El retiro indicado sale de{" "}
                  {placeName(pickupFrom)}.
                </p>
              ) : (
                <p className="mt-1 text-[#5d7479]">
                  Esta es la posición indicada para el retiro.
                </p>
              )}
            </div>
          ) : null}

          {moveAll ? null : (
            <div className="space-y-1.5">
              <Label htmlFor="rack-action-qty">
                {quantityFieldLabel(product, action)}
              </Label>
              <Input
                id="rack-action-qty"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
              {kgPerBox(product) != null ? (
                <p className="text-xs text-[#5d7479]">
                  Cada caja trae {kgPerBox(product)} kg
                </p>
              ) : null}
            </div>
          )}

          {action === "retirar" ? null : (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-sm text-[#0b1d22]">
                <input
                  type="checkbox"
                  checked={moveAll}
                  onChange={(event) => {
                    setMoveAll(event.target.checked);
                    setToId("");
                    setNewPallet("");
                    setError(null);
                  }}
                  className="mt-0.5 size-4 accent-[#1f6f78]"
                />
                <span>
                  <span className="font-medium">Mover todo</span>
                  <span className="mt-0.5 block text-xs text-[#5d7479]">
                    Mueve todo lo que contiene el rack al lugar que indiques.
                  </span>
                </span>
              </label>
              <div className="space-y-1.5">
                <Label htmlFor="rack-move-to">Sector de destino</Label>
                <select
                  id="rack-move-to"
                  className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={toId}
                  onChange={(event) => {
                    setToId(event.target.value);
                    setNewPallet("");
                  }}
                >
                  <option value="">Elegí rack, estantería o playa</option>
                  {destinations.map((position) => (
                    <option key={position.id} value={position.id}>
                      {placeName(position)}
                      {!moveAll && position.quantity > 0
                        ? ` · ${formatStock(product, position.quantity)}`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rack-move-pallet">Pallet nuevo de playa</Label>
                <Input
                  id="rack-move-pallet"
                  inputMode="numeric"
                  value={newPallet}
                  onChange={(event) => {
                    setNewPallet(event.target.value);
                    if (event.target.value.trim()) setToId("");
                  }}
                  placeholder="Si lo completás, el destino es este pallet"
                />
              </div>
            </div>
          )}

          {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
          <Button type="button" disabled={pending || loading} onClick={requestSubmit}>
            {action === "retirar"
              ? "Registrar retiro"
              : moveAll
                ? "Mover todo"
                : "Mover producto"}
          </Button>
        </DialogContent>
      </Dialog>

      {action === "retirar" ? (
        <WithdrawConfirmDialog
          open={confirmOpen}
          pending={pending}
          lines={cart}
          catalog={products}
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
          onConfirm={() => void submit()}
          onOpenChange={setConfirmOpen}
        />
      ) : (
        <MovementConfirmDialog
          open={confirmOpen}
          title="Confirmar movimiento"
          pending={pending}
          onOpenChange={setConfirmOpen}
          onConfirm={() => void submit()}
          lines={
            moveAll
              ? [
                  { label: "Acción", value: "Mover todo" },
                  { label: "Desde", value: rackName },
                  { label: "Hacia", value: destinationLabel || "Sin destino" },
                  {
                    label: "Contenido",
                    value: rackContents
                      .map((item) => `${item.label} · ${item.stock}`)
                      .join(" · "),
                  },
                ]
              : [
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
                  { label: "Desde", value: locationLabel },
                  {
                    label: "Hacia",
                    value: destinationLabel || "Sin destino",
                  },
                ]
          }
        />
      )}
    </>
  );
}
