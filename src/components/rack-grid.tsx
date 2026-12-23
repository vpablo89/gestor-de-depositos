"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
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
import { WithdrawSuccessAlert } from "@/components/withdraw-success-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const LEVELS_TOP_DOWN = [3, 2, 1] as const;
const TOTAL_POSITIONS = 16;
const TOTAL_LEVELS = 3;
const GAP = 12;
const CARD_HEIGHT = 280;
const DRAG_THRESHOLD = 8;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function visibleColumnCount(width: number) {
  if (width < 640) return 1;
  if (width < 1024) return 2;
  if (width < 1100) return 3;
  return 4;
}

function SlotCard({
  position,
  level,
  cell,
  writable,
  onOpen,
  onAdd,
}: {
  position: number;
  level: number;
  cell: SlotOccupancy | undefined;
  writable: boolean;
  onOpen: (cell: SlotOccupancy) => void;
  onAdd: (cell: SlotOccupancy | undefined) => void;
}) {
  const occupied = Boolean(cell?.pallet);

  return (
    <article
      className={[
        "flex h-full flex-col overflow-hidden rounded-2xl border p-4 shadow-sm",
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
        Posición {position} · {levelLabel(level)}
      </p>
      <p className="mt-1 font-heading text-lg">
        {cell?.pallet?.label ?? "Vacío"}
      </p>
      {occupied && cell ? (
        <button
          type="button"
          onClick={() => onOpen(cell)}
          className="mt-3 min-h-0 flex-1 overflow-y-auto text-left"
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
                const packingLine = grouped.variants.some(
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
                        {[electrode, packingLine].filter(Boolean).join(" · ")}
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
                              {[stock.packages, stock.perPackage, stock.total]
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
              onClick={() => onAdd(cell)}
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
}

export function RackGrid({
  rackId,
  title,
  orientation,
  occupancy,
  products,
  user,
  onSwipePastStart,
  onSwipePastEnd,
}: {
  rackId: string;
  title: string;
  orientation: string;
  occupancy: SlotOccupancy[];
  products: Product[];
  user: SessionUser;
  onSwipePastStart?: () => void;
  onSwipePastEnd?: () => void;
}) {
  const [selected, setSelected] = useState<SlotOccupancy | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [moveAllOpen, setMoveAllOpen] = useState(false);
  const [slotAction, setSlotAction] = useState<RackSlotAction | null>(null);
  const [actionItem, setActionItem] = useState<
    (PalletItem & { product: Product }) | null
  >(null);
  const [actionVariants, setActionVariants] = useState<
    Array<PalletItem & { product: Product }>
  >([]);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const [column, setColumn] = useState(0);
  const [row, setRow] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [metrics, setMetrics] = useState({
    cellWidth: 260,
    visibleCols: 4,
  });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });
  const suppressClickRef = useRef(false);

  const slotMap = useMemo(() => {
    const result = new Map<string, SlotOccupancy>();
    for (const item of occupancy) {
      result.set(`${item.slot.position}-${item.slot.level}`, item);
    }
    return result;
  }, [occupancy]);

  const filled = occupancy.filter((item) => item.pallet).length;
  const writable = canWrite(user.role);
  const visibleRows = 2;
  const maxColumn = Math.max(0, TOTAL_POSITIONS - metrics.visibleCols);
  const maxRow = Math.max(0, TOTAL_LEVELS - visibleRows);
  const stepX = metrics.cellWidth + GAP;
  const stepY = CARD_HEIGHT + GAP;
  const firstPosition = column + 1;
  const lastPosition = Math.min(
    TOTAL_POSITIONS,
    column + metrics.visibleCols,
  );
  const visibleLevels = LEVELS_TOP_DOWN.slice(row, row + visibleRows);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    function measure() {
      const node = viewportRef.current;
      if (!node) return;
      const width = node.clientWidth;
      const visibleCols = visibleColumnCount(width);
      const cellWidth =
        (width - GAP * (visibleCols - 1)) / Math.max(visibleCols, 1);
      setMetrics({ cellWidth, visibleCols });
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setColumn((value) => clamp(value, 0, maxColumn));
    setRow((value) => clamp(value, 0, maxRow));
  }, [maxColumn, maxRow]);

  useEffect(() => {
    if (dragging) return;
    setOffset({
      x: -column * stepX,
      y: -row * stepY,
    });
  }, [column, row, stepX, stepY, dragging]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    function handleWheel(event: WheelEvent) {
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      if (absX < 2 && absY < 2) return;
      const horizontal =
        event.deltaX > 12 || (absX < 2 && event.shiftKey && event.deltaY > 12)
          ? 1
          : event.deltaX < -12 ||
              (absX < 2 && event.shiftKey && event.deltaY < -12)
            ? -1
            : 0;
      const vertical =
        !event.shiftKey && event.deltaY > 12
          ? 1
          : !event.shiftKey && event.deltaY < -12
            ? -1
            : 0;
      const nextColumn = clamp(column + horizontal, 0, maxColumn);
      const nextRow = clamp(row + vertical, 0, maxRow);
      if (nextColumn === column && nextRow === row) return;
      event.preventDefault();
      setColumn(nextColumn);
      setRow(nextRow);
    }

    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [column, row, maxColumn, maxRow]);

  function snapTo(nextX: number, nextY: number, swipeX: number) {
    const nextColumn = clamp(Math.round(-nextX / stepX), 0, maxColumn);
    const nextRow = clamp(Math.round(-nextY / stepY), 0, maxRow);
    if (column === 0 && nextColumn === 0 && swipeX > 70) {
      onSwipePastStart?.();
    } else if (
      column === maxColumn &&
      nextColumn === maxColumn &&
      swipeX < -70
    ) {
      onSwipePastEnd?.();
    }
    setColumn(nextColumn);
    setRow(nextRow);
    setOffset({
      x: -nextColumn * stepX,
      y: -nextRow * stepY,
    });
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      moved: false,
    };
    suppressClickRef.current = false;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic or already-released pointers can skip capture.
      }
    }
    const minX = -maxColumn * stepX;
    const minY = -maxRow * stepY;
    setOffset({
      x: clamp(drag.originX + dx, minX - 48, 48),
      y: clamp(drag.originY + dy, minY - 48, 48),
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    drag.pointerId = -1;
    if (!drag.moved) return;
    suppressClickRef.current = true;
    setDragging(false);
    snapTo(drag.originX + dx, drag.originY + dy, dx);
  }

  function jumpTo(position: number, level: number) {
    const levelRow = LEVELS_TOP_DOWN.indexOf(
      level as (typeof LEVELS_TOP_DOWN)[number],
    );
    setColumn(clamp(position - 1, 0, maxColumn));
    setRow(clamp(levelRow, 0, maxRow));
  }

  function openSlot(cell: SlotOccupancy | undefined) {
    if (!cell) return;
    setSelected(cell);
  }

  function addProducts(cell: SlotOccupancy | undefined) {
    if (!cell || !writable) return;
    setSelected(cell);
    setIntakeOpen(true);
  }

  const trackWidth =
    TOTAL_POSITIONS * metrics.cellWidth + (TOTAL_POSITIONS - 1) * GAP;
  const trackHeight = TOTAL_LEVELS * CARD_HEIGHT + (TOTAL_LEVELS - 1) * GAP;
  const viewportHeight =
    visibleRows * CARD_HEIGHT + (visibleRows - 1) * GAP + (maxRow > 0 ? 28 : 0);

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

        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-white">
            Posiciones {firstPosition}–{lastPosition} de {TOTAL_POSITIONS}
            {" · "}
            {visibleLevels.map((level) => levelLabel(level)).join(" / ")}
          </p>
          <p className="max-w-full text-xs text-teal-50/80">
            Arrastrá en horizontal o en diagonal para recorrer el rack.
          </p>
        </div>

        <div
          className="mb-4 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${TOTAL_POSITIONS}, minmax(0, 1fr))` }}
          aria-label="Mapa del rack"
        >
          {LEVELS_TOP_DOWN.map((level, levelRow) =>
            Array.from({ length: TOTAL_POSITIONS }, (_, index) => {
              const position = index + 1;
              const cell = slotMap.get(`${position}-${level}`);
              const occupied = Boolean(cell?.pallet);
              const inView =
                position >= firstPosition &&
                position <= lastPosition &&
                levelRow >= row &&
                levelRow < row + visibleRows;
              return (
                <button
                  key={`${position}-${level}`}
                  type="button"
                  title={`Posición ${position} · ${levelLabel(level)}`}
                  onClick={() => jumpTo(position, level)}
                  className={[
                    "h-3 rounded-sm transition",
                    occupied ? "bg-[#f0b429]" : "bg-white/35",
                    inView ? "ring-2 ring-white" : "opacity-70 hover:opacity-100",
                  ].join(" ")}
                />
              );
            }),
          )}
        </div>

        <div
          ref={viewportRef}
          tabIndex={0}
          role="region"
          aria-label={`Carrusel de ${title}`}
          className={`relative overflow-hidden rounded-2xl outline-none ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{
            height: viewportHeight,
            touchAction: "none",
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={(event) => {
            if (!suppressClickRef.current) return;
            event.preventDefault();
            event.stopPropagation();
            suppressClickRef.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              setColumn((value) => clamp(value + 1, 0, maxColumn));
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              setColumn((value) => clamp(value - 1, 0, maxColumn));
            } else if (event.key === "ArrowDown") {
              event.preventDefault();
              setRow((value) => clamp(value + 1, 0, maxRow));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setRow((value) => clamp(value - 1, 0, maxRow));
            }
          }}
        >
          <div
            className="grid"
            style={{
              width: trackWidth,
              height: trackHeight,
              gap: GAP,
              gridTemplateColumns: `repeat(${TOTAL_POSITIONS}, ${metrics.cellWidth}px)`,
              gridTemplateRows: `repeat(${TOTAL_LEVELS}, ${CARD_HEIGHT}px)`,
              transform: `translate(${offset.x}px, ${offset.y}px)`,
              transition: dragging ? "none" : "transform 280ms ease",
            }}
          >
            {LEVELS_TOP_DOWN.map((level) =>
              Array.from({ length: TOTAL_POSITIONS }, (_, index) => {
                const position = index + 1;
                const cell = slotMap.get(`${position}-${level}`);
                return (
                  <SlotCard
                    key={`${position}-${level}`}
                    position={position}
                    level={level}
                    cell={cell}
                    writable={writable}
                    onOpen={openSlot}
                    onAdd={addProducts}
                  />
                );
              }),
            )}
          </div>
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
                                        setActionVariants(group);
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
                                        setActionVariants(group);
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
        variants={actionVariants}
        products={products}
        rackId={rackId}
        rackName={title}
        occupancy={occupancy}
        user={user}
        onSelectVariant={(item) => {
          const match = actionVariants.find(
            (entry) => entry.product.id === item.product.id,
          );
          if (match) setActionItem(match);
        }}
        onOpenChange={(open) => {
          if (!open) {
            setSlotAction(null);
            setActionItem(null);
            setActionVariants([]);
            setSelected(null);
          }
        }}
        onWithdrawn={(summary) => setWithdrawSuccess(summary)}
      />

      <WithdrawSuccessAlert
        open={withdrawSuccess != null}
        summary={withdrawSuccess ?? ""}
        onClose={() => setWithdrawSuccess(null)}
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
