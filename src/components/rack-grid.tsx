"use client";

import { useMemo, useState } from "react";
import type { SlotOccupancy } from "@/lib/types";
import { levelLabel } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const LEVELS = [3, 2, 1];

export function RackGrid({
  title,
  orientation,
  occupancy,
}: {
  title: string;
  orientation: string;
  occupancy: SlotOccupancy[];
}) {
  const [selected, setSelected] = useState<SlotOccupancy | null>(null);

  const map = useMemo(() => {
    const result = new Map<string, SlotOccupancy>();
    for (const item of occupancy) {
      result.set(`${item.slot.position}-${item.slot.level}`, item);
    }
    return result;
  }, [occupancy]);

  const filled = occupancy.filter((o) => o.pallet).length;

  return (
    <section className="animate-fade-up rounded-3xl border border-[#d7e4e7]/80 bg-white/80 p-4 shadow-[0_20px_60px_rgba(11,29,34,0.08)] backdrop-blur sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
            Orientación {orientation}
          </p>
          <h2 className="font-heading text-2xl text-[#0b1d22]">{title}</h2>
        </div>
        <Badge className="bg-[#0b1d22] text-white">
          {filled} / 48 posiciones ocupadas
        </Badge>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="min-w-[720px] space-y-2">
          {LEVELS.map((level) => (
            <div key={level} className="grid grid-cols-[72px_repeat(16,minmax(0,1fr))] gap-1.5">
              <div className="flex items-center text-xs font-medium text-[#4d6469]">
                {levelLabel(level)}
              </div>
              {Array.from({ length: 16 }, (_, i) => {
                const position = i + 1;
                const cell = map.get(`${position}-${level}`);
                const occupied = Boolean(cell?.pallet);
                const multi = (cell?.items.length ?? 0) > 1;
                return (
                  <button
                    key={`${position}-${level}`}
                    type="button"
                    onClick={() => cell && setSelected(cell)}
                    className={[
                      "group relative aspect-square rounded-md border transition duration-200",
                      occupied
                        ? "border-[#1f6f78]/30 bg-gradient-to-br from-[#1f6f78] to-[#0f3f45] text-white shadow-sm hover:scale-[1.04]"
                        : "border-dashed border-[#b7c7cb] bg-[#f3f7f8] text-[#7a9095] hover:border-[#1f6f78]/50 hover:bg-white",
                    ].join(" ")}
                    title={`Posición ${position} · ${levelLabel(level)}`}
                  >
                    <span className="absolute left-1 top-0.5 text-[10px] opacity-70">
                      {position}
                    </span>
                    {occupied ? (
                      <span className="absolute inset-0 grid place-items-center text-[10px] font-semibold leading-tight">
                        {cell?.pallet?.label.slice(-4)}
                        {multi ? (
                          <span className="mt-0.5 block h-1.5 w-1.5 rounded-full bg-[#f0b429]" />
                        ) : null}
                      </span>
                    ) : (
                      <span className="sr-only">Vacío</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {selected?.pallet
                ? `Pallet ${selected.pallet.label}`
                : "Posición vacía"}
            </DialogTitle>
            <DialogDescription>
              {selected
                ? `Posición ${selected.slot.position} · ${levelLabel(selected.slot.level)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selected?.pallet ? (
            <div className="space-y-3">
              {selected.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Pallet sin productos asignados.
                </p>
              ) : (
                selected.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-2xl border border-[#d7e4e7] bg-[#f7fbfc] p-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.product.photo_url ?? "/placeholder-product.svg"}
                      alt={item.product.description_es}
                      className="h-16 w-16 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#0b1d22]">
                        {item.product.description_es}
                      </p>
                      <p className="text-xs text-[#5d7479]">
                        {item.product.code} · {item.product.description_en}
                      </p>
                      <p className="mt-1 text-sm text-[#1f6f78]">
                        Cantidad en pallet: {item.quantity}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Esta ubicación está libre para un nuevo pallet.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
