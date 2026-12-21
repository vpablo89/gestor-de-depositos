"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from "lucide-react";
import type { PalletItem, Product, SlotOccupancy } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { formatElectrode } from "@/lib/electrodes";
import {
  describeGroupedStock,
  formatPresentation,
  groupSameProductItems,
} from "@/lib/presentation";
import { canWrite } from "@/lib/roles";
import { levelLabel } from "@/lib/labels";
import { RackIntakeDialog } from "@/components/rack-intake-dialog";
import { RackMoveAllDialog } from "@/components/rack-move-all-dialog";
import {
  RackSlotActionsDialog,
  type RackSlotAction,
} from "@/components/rack-slot-actions-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const LEVELS = [3, 2, 1] as const;
const POSITIONS_PER_PAGE = 4;
const TOTAL_POSITIONS = 16;

export function RackGrid({
  rackId,
  title,
  orientation,
  occupancy,
  products,
  user,
}: {
  rackId: string;
  title: string;
  orientation: string;
  occupancy: SlotOccupancy[];
  products: Product[];
  user: SessionUser;
}) {
  const [selected, setSelected] = useState<SlotOccupancy | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [moveAllOpen, setMoveAllOpen] = useState(false);
  const [slotAction, setSlotAction] = useState<RackSlotAction | null>(null);
  const [actionItem, setActionItem] = useState<
    (PalletItem & { product: Product }) | null
  >(null);
  const [positionPage, setPositionPage] = useState(0);
  const [levelIndex, setLevelIndex] = useState(0);

  const slotMap = useMemo(() => {
    const result = new Map<string, SlotOccupancy>();
    for (const item of occupancy) {
      result.set(`${item.slot.position}-${item.slot.level}`, item);
    }
    return result;
  }, [occupancy]);

  const filled = occupancy.filter((item) => item.pallet).length;
  const writable = canWrite(user.role);
  const pageCount = Math.ceil(TOTAL_POSITIONS / POSITIONS_PER_PAGE);
  const currentLevel = LEVELS[levelIndex] ?? 3;
  const firstPosition = positionPage * POSITIONS_PER_PAGE + 1;
  const visiblePositions = Array.from(
    { length: POSITIONS_PER_PAGE },
    (_, index) => firstPosition + index,
  );

  function openSlot(cell: SlotOccupancy | undefined) {
    if (!cell) return;
    setSelected(cell);
  }

  function addProducts(cell: SlotOccupancy | undefined) {
    if (!cell || !writable) return;
    setSelected(cell);
    setIntakeOpen(true);
  }

  return (
    <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-[#d7e4e7]/80 shadow-[0_20px_60px_rgba(11,29,34,0.08)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/rack-metal-celeste-naranja.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[#0b1d22]/62" />
      <div className="relative p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9ad7de]">
              Orientación {orientation}
            </p>
            <h2 className="font-heading text-2xl text-white">{title}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-[#f0b429] text-[#1a1200]">
              {filled} / 48 posiciones ocupadas
            </Badge>
            {writable ? (
              <Button
                type="button"
                className="bg-[#f0b429] text-[#1a1200] hover:bg-[#e0a61f]"
                disabled={filled === 0}
                onClick={() => setMoveAllOpen(true)}
              >
                Mover todo
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            className="border-white/30 bg-white/90"
            disabled={positionPage === 0}
            onClick={() => setPositionPage((value) => Math.max(0, value - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Posiciones anteriores
          </Button>
          <p className="text-sm text-white">
            Posiciones {firstPosition}–{firstPosition + POSITIONS_PER_PAGE - 1}{" "}
            de {TOTAL_POSITIONS}
          </p>
          <Button
            type="button"
            variant="outline"
            className="border-white/30 bg-white/90"
            disabled={positionPage >= pageCount - 1}
            onClick={() =>
              setPositionPage((value) => Math.min(pageCount - 1, value + 1))
            }
          >
            Posiciones siguientes
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="outline"
            className="border-white/30 bg-white/90"
            disabled={levelIndex === 0}
            onClick={() => setLevelIndex((value) => Math.max(0, value - 1))}
          >
            <ChevronUp className="h-4 w-4" />
            Nivel superior
          </Button>
          <p className="min-w-[8rem] text-center text-sm font-medium text-white">
            {levelLabel(currentLevel)}
          </p>
          <Button
            type="button"
            variant="outline"
            className="border-white/30 bg-white/90"
            disabled={levelIndex >= LEVELS.length - 1}
            onClick={() =>
              setLevelIndex((value) => Math.min(LEVELS.length - 1, value + 1))
            }
          >
            Nivel inferior
            <ChevronDown className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {visiblePositions.map((position) => {
            const cell = slotMap.get(`${position}-${currentLevel}`);
            const occupied = Boolean(cell?.pallet);
            return (
              <article
                key={`${position}-${currentLevel}`}
                className={[
                  "flex min-h-[268px] flex-col rounded-2xl border p-4 shadow-sm",
                  occupied
                    ? "border-[#7ec8d1]/40 bg-[#0f3f45]/88 text-white"
                    : "border-white/25 bg-white/88 text-[#0b1d22]",
                ].join(" ")}
              >
                <p
                  className={`text-xs uppercase tracking-wide ${
                    occupied ? "text-teal-100/80" : "text-[#5d7479]"
                  }`}
                >
                  Posición {position} · {levelLabel(currentLevel)}
                </p>
                <p className="mt-1 font-heading text-lg">
                  {cell?.pallet?.label ?? "Vacío"}
                </p>
                {occupied && cell ? (
                  <button
                    type="button"
                    onClick={() => openSlot(cell)}
                    className="mt-3 flex-1 text-left"
                  >
                    {cell.items.length === 0 ? (
                      <p className="text-sm text-teal-50/80">
                        Pallet sin productos asignados.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {groupSameProductItems(cell.items).map((group) => {
                          const product = group[0]?.product;
                          if (!product) return null;
                          const electrode = formatElectrode(product);
                          const packing = formatPresentation(product);
                          const grouped = describeGroupedStock(group);
                          const packingLine =
                            grouped.variants.some(
                              (stock) => stock.packages || stock.perPackage,
                            )
                              ? null
                              : packing;
                          return (
                            <li
                              key={group.map((item) => item.id).join("-")}
                              className="rounded-xl bg-white/10 px-3 py-2"
                            >
                              <p className="text-xs text-teal-100/80">
                                {product.numeric_code || product.code}
                              </p>
                              <p className="font-medium leading-snug">
                                {product.description_es}
                              </p>
                              {electrode || packingLine ? (
                                <p className="mt-1 text-xs text-teal-50/80">
                                  {[electrode, packingLine]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              ) : null}
                              {group.length === 1 ? (
                                <>
                                  {grouped.variants[0]?.packages ? (
                                    <p className="mt-1 text-sm font-semibold text-[#f0b429]">
                                      {grouped.variants[0].packages}
                                    </p>
                                  ) : null}
                                  {grouped.variants[0]?.perPackage ? (
                                    <p className="text-xs text-teal-50/90">
                                      {grouped.variants[0].perPackage}
                                    </p>
                                  ) : null}
                                  <p
                                    className={`text-sm font-semibold text-[#f0b429] ${
                                      grouped.variants[0]?.packages ? "" : "mt-1"
                                    }`}
                                  >
                                    {grouped.total}
                                  </p>
                                </>
                              ) : (
                                <>
                                  <ul className="mt-1 space-y-1">
                                    {grouped.variants.map((stock, index) => (
                                      <li
                                        key={`${product.id}-${index}`}
                                        className="text-xs text-teal-50/90"
                                      >
                                        {[
                                          stock.packages,
                                          stock.perPackage,
                                          stock.total,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </li>
                                    ))}
                                  </ul>
                                  {grouped.packages ? (
                                    <p className="mt-1 text-sm font-semibold text-[#f0b429]">
                                      {grouped.packages}
                                    </p>
                                  ) : null}
                                  <p className="text-sm font-semibold text-[#f0b429]">
                                    {grouped.total}
                                  </p>
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </button>
                ) : (
                  <div className="mt-auto flex flex-1 flex-col justify-end pt-4">
                    <p className="mb-3 text-sm text-[#5d7479]">
                      Esta posición está libre.
                    </p>
                    {writable ? (
                      <Button
                        type="button"
                        className="w-full bg-[#f0b429] text-[#1a1200] hover:bg-[#e0a61f]"
                        onClick={() => addProducts(cell)}
                      >
                        Agregar productos
                      </Button>
                    ) : (
                      <p className="text-sm text-[#5d7479]">Sin productos</p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <Dialog
        open={Boolean(selected) && !intakeOpen && !slotAction}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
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
                groupSameProductItems(selected.items).map((group) => {
                  const product = group[0]?.product;
                  if (!product) return null;
                  const grouped = describeGroupedStock(group);
                  return (
                    <div
                      key={group.map((item) => item.id).join("-")}
                      className="flex gap-3 rounded-2xl border border-[#d7e4e7] bg-[#f7fbfc] p-3"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.photo_url ?? "/placeholder-product.svg"}
                        alt={product.description_es}
                        className="h-16 w-16 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[#0b1d22]">
                          {product.description_es}
                        </p>
                        <p className="text-xs text-[#5d7479]">
                          {product.code} · {product.description_en}
                        </p>
                        <div className="mt-1 space-y-2 text-sm text-[#1f6f78]">
                          {group.map((item, index) => {
                            const stock = grouped.variants[index];
                            return (
                              <div key={item.id}>
                                {stock?.packages ? <p>{stock.packages}</p> : null}
                                {stock?.perPackage ? (
                                  <p>{stock.perPackage}</p>
                                ) : null}
                                {stock ? <p>{stock.total}</p> : null}
                                {writable ? (
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setActionItem(item);
                                        setSlotAction("retirar");
                                      }}
                                    >
                                      Retirar
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setActionItem(item);
                                        setSlotAction("mover");
                                      }}
                                    >
                                      Mover
                                    </Button>
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                          {group.length > 1 ? (
                            <div className="border-t border-[#d7e4e7] pt-2 font-medium text-[#0b1d22]">
                              {grouped.packages ? <p>{grouped.packages}</p> : null}
                              <p>{grouped.total}</p>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Esta ubicación está libre para un nuevo pallet.
            </p>
          )}
          {writable ? (
            <Button
              type="button"
              className="w-full"
              onClick={() => setIntakeOpen(true)}
            >
              Agregar productos
            </Button>
          ) : null}
        </DialogContent>
      </Dialog>

      <RackIntakeDialog
        open={intakeOpen}
        slot={selected}
        rackName={title}
        products={products}
        user={user}
        onOpenChange={(open) => {
          setIntakeOpen(open);
          if (!open) setSelected(null);
        }}
      />

      <RackSlotActionsDialog
        open={Boolean(slotAction)}
        action={slotAction}
        slot={selected}
        product={actionItem?.product ?? null}
        quantityOnSlot={actionItem?.quantity ?? 0}
        rackId={rackId}
        rackName={title}
        occupancy={occupancy}
        user={user}
        onOpenChange={(open) => {
          if (!open) {
            setSlotAction(null);
            setActionItem(null);
            setSelected(null);
          }
        }}
      />

      <RackMoveAllDialog
        open={moveAllOpen}
        rackId={rackId}
        rackName={title}
        occupancy={occupancy}
        user={user}
        onOpenChange={setMoveAllOpen}
      />
    </section>
  );
}
