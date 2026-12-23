"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Product, Rack, SlotOccupancy } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { RackGrid } from "@/components/rack-grid";

export function RacksBrowser({
  racks,
  products,
  user,
}: {
  racks: Array<{ rack: Rack; occupancy: SlotOccupancy[] }>;
  products: Product[];
  user: SessionUser;
}) {
  const [index, setIndex] = useState(0);
  const swipeRef = useRef({ pointerId: -1, startX: 0, startY: 0 });
  const current = racks[index] ?? null;

  if (!current) {
    return (
      <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
        No hay racks cargados.
      </p>
    );
  }

  function goTo(nextIndex: number) {
    setIndex(Math.min(racks.length - 1, Math.max(0, nextIndex)));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    swipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const swipe = swipeRef.current;
    if (swipe.pointerId !== event.pointerId) return;
    swipe.pointerId = -1;
    const dx = event.clientX - swipe.startX;
    const dy = event.clientY - swipe.startY;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) goTo(index + 1);
    else goTo(index - 1);
  }

  return (
    <div className="space-y-4">
      <div
        className="flex cursor-grab items-center justify-between gap-3 rounded-2xl border border-[#d7e4e7] bg-white px-4 py-3 active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeRef.current.pointerId = -1;
        }}
      >
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#5d7479]">
            Arrastrá para cambiar de rack
          </p>
          <p className="font-heading text-lg text-[#0b1d22]">{current.rack.name}</p>
        </div>
        <div className="flex items-center gap-2">
          {racks.map((item, rackIndex) => (
            <button
              key={item.rack.id}
              type="button"
              aria-label={item.rack.name}
              onClick={() => goTo(rackIndex)}
              className={[
                "h-2.5 rounded-full transition",
                rackIndex === index
                  ? "w-8 bg-[#1f6f78]"
                  : "w-2.5 bg-[#c5d6d9] hover:bg-[#1f6f78]/60",
              ].join(" ")}
            />
          ))}
          <p className="ml-2 text-sm text-[#5d7479]">
            {index + 1} / {racks.length}
          </p>
        </div>
      </div>
      <RackGrid
        key={current.rack.id}
        rackId={current.rack.id}
        title={current.rack.name}
        orientation={current.rack.orientation}
        occupancy={current.occupancy}
        products={products}
        user={user}
        onSwipePastStart={() => goTo(index - 1)}
        onSwipePastEnd={() => goTo(index + 1)}
      />
    </div>
  );
}
