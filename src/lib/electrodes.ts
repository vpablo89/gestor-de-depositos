import type { Product } from "@/lib/types";

export const ELECTRODE_DIAMETERS = [2, 2.5, 3.25, 4] as const;
export const DEFAULT_ELECTRODE_LENGTH_CM = 35;

export type ElectrodeDiameter = (typeof ELECTRODE_DIAMETERS)[number];

export function isElectrodeText(...parts: Array<string | null | undefined>): boolean {
  return parts.some((part) => (part ?? "").toLowerCase().includes("electrodo"));
}

export function isElectrodeProduct(
  product: Pick<Product, "category" | "description_es" | "description_en">,
): boolean {
  return isElectrodeText(
    product.category,
    product.description_es,
    product.description_en,
  );
}

export function formatElectrodeDiameter(value: number): string {
  if (value === 2) return "2.0";
  if (value === 2.5) return "2.5";
  if (value === 3.25) return "3.25";
  if (value === 4) return "4.00";
  return String(value);
}

export function parseElectrodeDiameter(value: unknown): ElectrodeDiameter | null {
  const raw = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return ELECTRODE_DIAMETERS.find((item) => item === parsed) ?? null;
}

export function parseElectrodeLength(value: unknown): number | null {
  const raw = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!raw) return DEFAULT_ELECTRODE_LENGTH_CM;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function normalizeElectrodeType(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/^E/, "");
}

export function parseElectrodeFromDescription(description: string): {
  diameter: ElectrodeDiameter | null;
  type: string;
} {
  const diameterMatch = description.match(
    /(?:Ø|ø|diam(?:etro)?\.?\s*)\s*(\d+(?:[.,]\d+)?)/i,
  );
  const looseDiameter = description.match(
    /\b(2(?:[.,]0+)?|2[.,]5|3[.,]25|4(?:[.,]0+)?)\b/,
  );
  const typeMatch = description.match(/\bE?(60\d{2}|70\d{2})\b/i);
  return {
    diameter: parseElectrodeDiameter(
      diameterMatch?.[1] ?? looseDiameter?.[1] ?? "",
    ),
    type: typeMatch ? normalizeElectrodeType(typeMatch[1]) : "",
  };
}

export function electrodeDetails(input: {
  diameter: unknown;
  type: unknown;
  length: unknown;
}): {
  electrode_diameter: ElectrodeDiameter;
  electrode_type: string;
  electrode_length_cm: number;
} {
  const diameter = parseElectrodeDiameter(input.diameter);
  const type = normalizeElectrodeType(input.type);
  const length = parseElectrodeLength(input.length);
  if (diameter == null) {
    throw new Error("Elegí el diámetro: 2.0, 2.5, 3.25 o 4.00");
  }
  if (!type) throw new Error("Ingresá el tipo de electrodo, por ejemplo 6013");
  if (length == null) throw new Error("Ingresá la longitud del electrodo");
  return {
    electrode_diameter: diameter,
    electrode_type: type,
    electrode_length_cm: length,
  };
}

export function formatElectrode(
  product: Pick<
    Product,
    "electrode_diameter" | "electrode_type" | "electrode_length_cm"
  >,
): string | null {
  const parts = [
    product.electrode_diameter == null
      ? ""
      : `Ø ${formatElectrodeDiameter(product.electrode_diameter)}`,
    product.electrode_type,
    product.electrode_length_cm == null
      ? ""
      : `${product.electrode_length_cm} cm`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}
