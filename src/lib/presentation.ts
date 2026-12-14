import type {
  Product,
  ProductPresentation,
  PresentationUnit,
} from "@/lib/types";

export const PRESENTATIONS: Array<{ id: ProductPresentation; label: string }> = [
  { id: "caja", label: "Caja" },
  { id: "bolsa", label: "Bolsa" },
  { id: "lata", label: "Lata" },
  { id: "balde", label: "Balde" },
  { id: "bidon", label: "Bidón" },
];

export const BOX_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "unidades", label: "Unidades" },
  { id: "kg", label: "Kg" },
  { id: "litros", label: "Litros" },
];

export const BAG_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "unidades", label: "Cantidad de unidades" },
  { id: "kg", label: "Peso en kg" },
];

export const CAN_LITERS = [1, 4, 20] as const;
export const BUCKET_LITERS = [1, 5, 10, 20] as const;
export const JERRYCAN_LITERS = [1, 2, 4, 5, 10, 20] as const;

export function isProductPresentation(
  value: unknown,
): value is ProductPresentation {
  return (
    value === "caja" ||
    value === "bolsa" ||
    value === "lata" ||
    value === "balde" ||
    value === "bidon"
  );
}

export function isPresentationUnit(value: unknown): value is PresentationUnit {
  return value === "unidades" || value === "kg" || value === "litros";
}

export function parsePositiveAmount(value: unknown): number | null {
  const raw =
    typeof value === "number" ? String(value) : String(value ?? "").trim();
  if (!raw) return null;
  const parsed = Number(raw.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function litersFor(presentation: ProductPresentation): readonly number[] | null {
  if (presentation === "lata") return CAN_LITERS;
  if (presentation === "balde") return BUCKET_LITERS;
  if (presentation === "bidon") return JERRYCAN_LITERS;
  return null;
}

export function presentationDetails(
  presentation: ProductPresentation | null,
  unit: unknown,
  amount: unknown,
): { content_unit: PresentationUnit; content_amount: number } {
  if (!presentation) {
    throw new Error("Elegí si viene en caja, bolsa, lata, balde o bidón");
  }
  const parsed = parsePositiveAmount(amount);
  if (presentation === "caja") {
    if (unit !== "unidades" && unit !== "kg" && unit !== "litros") {
      throw new Error("Indicá si la caja guarda unidades, kg o litros");
    }
    if (parsed == null) {
      throw new Error("Indicá cuántas unidades, kg o litros trae la caja");
    }
    return { content_unit: unit, content_amount: parsed };
  }
  if (presentation === "bolsa") {
    if (unit !== "unidades" && unit !== "kg") {
      throw new Error("Indicá si la bolsa se cuenta por unidades o por peso en kg");
    }
    if (parsed == null) {
      throw new Error(
        unit === "kg"
          ? "Indicá el peso de la bolsa en kg"
          : "Indicá la cantidad de unidades de la bolsa",
      );
    }
    return { content_unit: unit, content_amount: parsed };
  }
  const allowed = litersFor(presentation);
  if (!allowed || unit !== "litros" || parsed == null || !allowed.includes(parsed)) {
    const label =
      presentation === "lata"
        ? "de la lata"
        : presentation === "balde"
          ? "del balde"
          : "del bidón";
    throw new Error(
      `Elegí la capacidad ${label}: ${allowed?.join(", ")} litros`,
    );
  }
  return { content_unit: "litros", content_amount: parsed };
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: 3,
  }).format(value);
}

export function formatPresentation(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
): string | null {
  if (!product.presentation) return null;
  const label =
    PRESENTATIONS.find((item) => item.id === product.presentation)?.label ??
    product.presentation;
  if (product.content_amount == null || !product.content_unit) return label;
  const amount = formatAmount(product.content_amount);
  if (product.content_unit === "litros") {
    return `${label} · ${amount} ${product.content_amount === 1 ? "litro" : "litros"}`;
  }
  if (product.content_unit === "kg") return `${label} · ${amount} kg`;
  return `${label} · ${amount} ${product.content_amount === 1 ? "unidad" : "unidades"}`;
}
