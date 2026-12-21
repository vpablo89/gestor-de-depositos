"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Product, Rack, SlotOccupancy } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { RackGrid } from "@/components/rack-grid";
import { Button } from "@/components/ui/button";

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
  const current = racks[index] ?? null;
  const previous = index > 0 ? racks[index - 1] : null;
  const next = index < racks.length - 1 ? racks[index + 1] : null;

  if (!current) {
    return (
      <p className="rounded-3xl border border-[#d7e4e7] bg-white p-6 text-sm text-[#5d7479]">
        No hay racks cargados.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={!previous}
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
          {previous ? previous.rack.name : "Rack anterior"}
        </Button>
        <p className="text-sm text-[#5d7479]">
          Rack {index + 1} de {racks.length}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={!next}
          onClick={() =>
            setIndex((value) => Math.min(racks.length - 1, value + 1))
          }
        >
          {next ? next.rack.name : "Rack siguiente"}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <RackGrid
        key={current.rack.id}
        rackId={current.rack.id}
        title={current.rack.name}
        orientation={current.rack.orientation}
        occupancy={current.occupancy}
        products={products}
        user={user}
      />
    </div>
  );
}
