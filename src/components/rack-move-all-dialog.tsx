"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { SlotOccupancy, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { formatStock } from "@/lib/presentation";
import { canWrite } from "@/lib/roles";
import { levelLabel } from "@/lib/labels";
import { MovementConfirmDialog } from "@/components/movement-confirm-dialog";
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

function placeName(position: WarehousePosition) {
  return `${position.group} · ${position.label}`;
}

export function rackContentsSummary(occupancy: SlotOccupancy[]) {
  return occupancy.flatMap((cell) =>
    cell.items
      .filter((item) => item.quantity > 0)
      .map((item) => ({
        key: item.id,
        position: `P${cell.slot.position} · ${levelLabel(cell.slot.level)}`,
        label: `${item.product.numeric_code || item.product.code} · ${item.product.description_es}`,
        stock: formatStock(item.product, item.quantity),
      })),
  );
}

export function RackMoveAllDialog({
  open,
  rackId,
  rackName,
  occupancy,
  user,
  onOpenChange,
}: {
  open: boolean;
  rackId: string;
  rackName: string;
  occupancy: SlotOccupancy[];
  user: SessionUser;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [toId, setToId] = useState("");
  const [newPallet, setNewPallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const contents = useMemo(() => rackContentsSummary(occupancy), [occupancy]);
  const destinationId = newPallet.trim()
    ? `playa:${newPallet.trim()}`
    : toId;
  const destinationLabel = newPallet.trim()
    ? `Playa · Pallet ${newPallet.trim()}`
    : positions.find((position) => position.id === toId)
      ? placeName(positions.find((position) => position.id === toId)!)
      : "";

  useEffect(() => {
    if (!open) {
      setToId("");
      setNewPallet("");
      setError(null);
      setConfirmOpen(false);
      setPositions([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch("/api/positions")
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (!cancelled) {
          setPositions(Array.isArray(body) ? body : []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("No se pudieron cargar los destinos");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!canWrite(user.role)) return null;

  function requestSubmit() {
    if (contents.length === 0) {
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
  }

  async function submit() {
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
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setConfirmOpen(false);
      setError(body.error ?? "No se pudo mover el rack");
      return;
    }
    setConfirmOpen(false);
    onOpenChange(false);
    router.refresh();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Mover todo</DialogTitle>
            <DialogDescription>
              Mueve todo lo que contiene {rackName} al lugar que indiques.
            </DialogDescription>
          </DialogHeader>

          {contents.length === 0 ? (
            <p className="text-sm text-[#5d7479]">
              Este rack no tiene productos para mover.
            </p>
          ) : (
            <ul className="max-h-40 space-y-2 overflow-y-auto rounded-2xl bg-[#f7fbfc] px-3 py-3">
              {contents.map((item) => (
                <li key={item.key} className="text-sm text-[#0b1d22]">
                  <p className="font-medium">{item.label}</p>
                  <p className="text-xs text-[#5d7479]">
                    {item.position} · {item.stock}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {loading ? (
            <p className="text-sm text-[#5d7479]">Buscando destinos…</p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="rack-move-all-to">Sector de destino</Label>
            <select
              id="rack-move-all-to"
              className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
              value={toId}
              onChange={(event) => {
                setToId(event.target.value);
                setNewPallet("");
              }}
            >
              <option value="">Elegí rack, estantería o playa</option>
              {positions.map((position) => (
                <option key={position.id} value={position.id}>
                  {placeName(position)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rack-move-all-pallet">Pallet nuevo de playa</Label>
            <Input
              id="rack-move-all-pallet"
              inputMode="numeric"
              value={newPallet}
              onChange={(event) => {
                setNewPallet(event.target.value);
                if (event.target.value.trim()) setToId("");
              }}
              placeholder="Si lo completás, el destino es este pallet"
            />
          </div>

          {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
          <Button
            type="button"
            disabled={pending || loading || contents.length === 0}
            onClick={requestSubmit}
          >
            Mover todo
          </Button>
        </DialogContent>
      </Dialog>

      <MovementConfirmDialog
        open={confirmOpen}
        title="Confirmar movimiento"
        pending={pending}
        onOpenChange={setConfirmOpen}
        onConfirm={() => void submit()}
        lines={[
          { label: "Acción", value: "Mover todo" },
          { label: "Desde", value: rackName },
          { label: "Hacia", value: destinationLabel || "Sin destino" },
          {
            label: "Contenido",
            value:
              contents.length === 0
                ? "Sin productos"
                : contents
                    .map((item) => `${item.label} · ${item.stock}`)
                    .join(" · "),
          },
        ]}
      />
    </>
  );
}
