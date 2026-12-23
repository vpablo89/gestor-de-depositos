import type { WarehousePosition } from "@/lib/types";

export function placeName(position: WarehousePosition) {
  return `${position.group} · ${position.label}`;
}

export function occupiedPositions(positions: WarehousePosition[]) {
  return positions
    .filter((position) => position.quantity > 0)
    .sort((a, b) => {
      const left = a.pickupPriority ?? 999;
      const right = b.pickupPriority ?? 999;
      return left - right || placeName(a).localeCompare(placeName(b));
    });
}

export function prioritiesAreComplete(positions: WarehousePosition[]) {
  if (positions.length < 2) return true;
  const numbers = positions.map((position) => position.pickupPriority);
  if (numbers.some((value) => value == null)) return false;
  const unique = [...new Set(numbers)].sort((a, b) => Number(a) - Number(b));
  return unique.join(",") === positions.map((_, index) => index + 1).join(",");
}

export function pickupFromPositions(positions: WarehousePosition[]) {
  const occupied = occupiedPositions(positions);
  if (occupied.length === 1) return occupied[0] ?? null;
  return occupied.find((position) => position.pickupPriority === 1) ?? null;
}
