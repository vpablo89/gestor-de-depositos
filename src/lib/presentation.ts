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
  { id: "tambor", label: "Tambor" },
];

export const INTAKE_PRESENTATIONS: Array<{
  id: ProductPresentation;
  label: string;
}> = [
  { id: "caja", label: "Caja" },
  { id: "balde", label: "Balde" },
  { id: "bidon", label: "Bidón" },
  { id: "tambor", label: "Tambor" },
];

export const BOX_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "unidades", label: "Unidades" },
  { id: "kg", label: "Peso" },
  { id: "litros", label: "Litros" },
];

export const INTAKE_BOX_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "unidades", label: "Unidades" },
  { id: "kg", label: "Peso" },
];

export const BAG_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "unidades", label: "Cantidad de unidades" },
  { id: "kg", label: "Peso en kg" },
];

export const CONTAINER_UNITS: Array<{ id: PresentationUnit; label: string }> = [
  { id: "litros", label: "Litros" },
  { id: "kg", label: "Kg" },
];

export const CAN_LITERS = [1, 4, 20] as const;
export const BUCKET_LITERS = [1, 5, 10, 20] as const;
export const JERRYCAN_LITERS = [1, 2, 4, 5, 10, 20] as const;
export const TAMBOR_LITERS = 200;

export function isProductPresentation(
  value: unknown,
): value is ProductPresentation {
  return (
    value === "caja" ||
    value === "bolsa" ||
    value === "lata" ||
    value === "balde" ||
    value === "bidon" ||
    value === "tambor"
  );
}

export function isPresentationUnit(value: unknown): value is PresentationUnit {
  return value === "unidades" || value === "kg" || value === "litros";
}

export function isContainerPresentation(
  value: unknown,
): value is "balde" | "bidon" | "tambor" {
  return value === "balde" || value === "bidon" || value === "tambor";
}

export function parsePositiveAmount(value: unknown): number | null {
  const raw =
    typeof value === "number" ? String(value) : String(value ?? "").trim();
  if (!raw) return null;
  const parsed = Number(raw.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function parsePositiveInteger(value: unknown): number | null {
  const parsed = parsePositiveAmount(value);
  if (parsed == null || !Number.isInteger(parsed)) return null;
  return parsed;
}

function litersFor(presentation: ProductPresentation): readonly number[] | null {
  if (presentation === "lata") return CAN_LITERS;
  return null;
}

export function presentationDetails(
  presentation: ProductPresentation | null,
  unit: unknown,
  amount: unknown,
): { content_unit: PresentationUnit; content_amount: number } {
  if (!presentation) {
    throw new Error("Elegí si viene en caja, bolsa, lata, balde, bidón o tambor");
  }
  const parsed = parsePositiveAmount(amount);
  if (presentation === "caja") {
    if (unit !== "unidades" && unit !== "kg" && unit !== "litros") {
      throw new Error("Indicá si la caja se mide en unidades o en peso");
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
  if (presentation === "balde" || presentation === "bidon") {
    if (unit !== "litros" && unit !== "kg") {
      throw new Error(
        presentation === "balde"
          ? "Indicá si el balde viene medido en litros o en kg"
          : "Indicá si el bidón viene medido en litros o en kg",
      );
    }
    if (parsed == null) {
      throw new Error(
        unit === "kg"
          ? `Indicá cuántos kg vienen por ${presentation === "balde" ? "balde" : "bidón"}`
          : `Indicá cuántos litros vienen por ${presentation === "balde" ? "balde" : "bidón"}`,
      );
    }
    return { content_unit: unit, content_amount: parsed };
  }
  if (presentation === "tambor") {
    return { content_unit: "litros", content_amount: TAMBOR_LITERS };
  }
  const allowed = litersFor(presentation);
  if (!allowed || unit !== "litros" || parsed == null || !allowed.includes(parsed)) {
    throw new Error(`Elegí la capacidad de la lata: ${allowed?.join(", ")} litros`);
  }
  return { content_unit: "litros", content_amount: parsed };
}

export function intakeStockQuantity(input: {
  presentation: ProductPresentation;
  contentAmount: unknown;
  boxes?: unknown;
  containers?: unknown;
}): number {
  if (input.presentation === "caja") {
    const boxes = parsePositiveInteger(input.boxes);
    const perBox = parsePositiveAmount(input.contentAmount);
    if (boxes == null) throw new Error("Indicá cuántas cajas se ingresan");
    if (perBox == null) throw new Error("Indicá la cantidad que contiene la caja");
    const total = boxes * perBox;
    if (!Number.isInteger(total) || total <= 0) {
      throw new Error("El total ingresado tiene que ser un número entero");
    }
    return total;
  }
  const containers = parsePositiveInteger(input.containers);
  if (containers == null) {
    throw new Error("Indicá cuántos envases se ingresan");
  }
  return containers;
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: 3,
  }).format(value);
}

function containerNoun(
  presentation: "balde" | "bidon" | "tambor",
  quantity: number,
): string {
  if (presentation === "balde") return quantity === 1 ? "balde" : "baldes";
  if (presentation === "bidon") return quantity === 1 ? "bidón" : "bidones";
  return quantity === 1 ? "tambor" : "tambores";
}

function contentLabel(
  unit: PresentationUnit | null,
  amount: number | null,
): string | null {
  if (unit == null || amount == null) return null;
  const formatted = formatAmount(amount);
  if (unit === "litros") {
    return `${formatted} ${amount === 1 ? "litro" : "litros"}`;
  }
  if (unit === "kg") return `${formatted} kg`;
  return `${formatted} ${amount === 1 ? "unidad" : "unidades"}`;
}

export function isProductSketch(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
): boolean {
  return (
    product.presentation == null ||
    product.content_unit == null ||
    product.content_amount == null
  );
}

export function packingFromProduct(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
): {
  presentation: ProductPresentation | "";
  contentUnit: PresentationUnit | "";
  contentAmount: string;
} {
  return {
    presentation: product.presentation ?? "",
    contentUnit: product.content_unit ?? "",
    contentAmount:
      product.content_amount == null ? "" : String(product.content_amount),
  };
}

export function formatPresentation(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
): string | null {
  if (!product.presentation) return null;
  const label =
    PRESENTATIONS.find((item) => item.id === product.presentation)?.label ??
    product.presentation;
  const content = contentLabel(product.content_unit, product.content_amount);
  if (!content) return label;
  return `${label} · ${content}`;
}

export function kgPerBox(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
): number | null {
  if (
    product.presentation === "caja" &&
    product.content_unit === "kg" &&
    product.content_amount != null &&
    product.content_amount > 0
  ) {
    return product.content_amount;
  }
  return null;
}

export function enteredQuantityToStock(
  product: Pick<Product, "presentation" | "content_unit" | "content_amount">,
  entered: number,
): number {
  const perBox = kgPerBox(product);
  return perBox == null ? entered : entered * perBox;
}

export function quantityFieldLabel(
  product: Pick<
    Product,
    "presentation" | "content_unit" | "content_amount"
  >,
  action?: "retirar" | "mover" | "ingresar",
): string {
  const verb = action ? ` a ${action}` : "";
  if (kgPerBox(product) != null) return `Cajas${verb}`;
  if (product.presentation === "balde") return `Baldes${verb}`;
  if (product.presentation === "bidon") return `Bidones${verb}`;
  if (product.presentation === "tambor") return `Tambores${verb}`;
  return action ? `Cantidad${verb}` : "Cantidad";
}

export type StockDescription = {
  packages: string | null;
  perPackage: string | null;
  total: string;
};

function wholePackages(amount: number, perPackage: number): number | null {
  if (!(perPackage > 0) || amount < 0) return null;
  const packages = amount / perPackage;
  const rounded = Math.round(packages);
  if (Math.abs(packages - rounded) < 1e-6) return rounded;
  const whole = Math.floor(packages + 1e-9);
  return whole > 0 ? whole : amount === 0 ? 0 : null;
}

function totalContentLabel(
  unit: PresentationUnit | null,
  amount: number,
): string {
  const formatted = formatAmount(amount);
  if (unit === "kg") return `${formatted} kg en total`;
  if (unit === "litros") {
    return `${formatted} ${amount === 1 ? "litro" : "litros"} en total`;
  }
  if (unit === "unidades") {
    return `${formatted} ${amount === 1 ? "unidad" : "unidades"} en total`;
  }
  return `${formatted} en total`;
}

export function describeStock(
  product: Pick<
    Product,
    "presentation" | "content_unit" | "content_amount" | "stock"
  >,
  quantity = product.stock,
): StockDescription {
  const amount = Math.max(0, quantity);
  if (isContainerPresentation(product.presentation)) {
    const noun = containerNoun(product.presentation, amount);
    const content = contentLabel(product.content_unit, product.content_amount);
    const totalAmount =
      product.content_amount != null && product.content_amount > 0
        ? amount * product.content_amount
        : null;
    return {
      packages: `${formatAmount(amount)} ${noun}`,
      perPackage: content ? `${content} cada uno` : null,
      total:
        totalAmount != null
          ? totalContentLabel(product.content_unit, totalAmount)
          : `${formatAmount(amount)} ${noun}`,
    };
  }

  if (
    product.presentation === "caja" &&
    product.content_amount != null &&
    product.content_amount > 0
  ) {
    const perBox = product.content_amount;
    const boxes = wholePackages(amount, perBox);
    const content = contentLabel(product.content_unit, perBox);
    return {
      packages:
        boxes == null
          ? null
          : `${formatAmount(boxes)} ${boxes === 1 ? "caja" : "cajas"}`,
      perPackage: content ? `${content} cada caja` : null,
      total: totalContentLabel(product.content_unit, amount),
    };
  }

  return {
    packages: null,
    perPackage: formatPresentation(product),
    total: formatAmount(amount),
  };
}

export function catalogProductKey(
  product: Pick<Product, "numeric_code" | "code" | "description_es" | "content_unit">,
): string {
  return [
    product.numeric_code || product.code,
    product.description_es,
    product.content_unit ?? "",
  ].join("|");
}

export function groupCatalogProducts(products: Product[]): Product[][] {
  const groups: Product[][] = [];
  const index = new Map<string, number>();
  for (const product of products) {
    const key = catalogProductKey(product);
    const existing = index.get(key);
    if (existing == null) {
      index.set(key, groups.length);
      groups.push([product]);
    } else {
      groups[existing]?.push(product);
    }
  }
  return groups.map((group) =>
    [...group].sort((left, right) => {
      const leftAmount = left.content_amount ?? -1;
      const rightAmount = right.content_amount ?? -1;
      return rightAmount - leftAmount || left.id.localeCompare(right.id);
    }),
  );
}

export function groupSameProductItems<
  T extends { product: Product; quantity: number },
>(items: T[]): T[][] {
  const groups: T[][] = [];
  const index = new Map<string, number>();
  for (const item of items) {
    const key = catalogProductKey(item.product);
    const existing = index.get(key);
    if (existing == null) {
      index.set(key, groups.length);
      groups.push([item]);
    } else {
      groups[existing]?.push(item);
    }
  }
  return groups;
}

export function describeGroupedStock(
  items: Array<{
    product: Pick<
      Product,
      "presentation" | "content_unit" | "content_amount" | "stock"
    >;
    quantity: number;
  }>,
): {
  variants: StockDescription[];
  packages: string | null;
  total: string;
} {
  const variants = items.map((item) => describeStock(item.product, item.quantity));
  if (items.length <= 1) {
    const only = variants[0] ?? {
      packages: null,
      perPackage: null,
      total: "0",
    };
    return { variants, packages: only.packages, total: only.total };
  }

  const unit = items[0]?.product.content_unit ?? null;
  const sameUnit = items.every((item) => item.product.content_unit === unit);
  const allBoxes = items.every((item) => item.product.presentation === "caja");
  const totalAmount = items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity),
    0,
  );

  let packages: string | null = null;
  if (allBoxes) {
    let boxes = 0;
    let complete = true;
    for (const item of items) {
      const perBox = item.product.content_amount;
      if (perBox == null || perBox <= 0) {
        complete = false;
        break;
      }
      const count = wholePackages(Math.max(0, item.quantity), perBox);
      if (count == null) {
        complete = false;
        break;
      }
      boxes += count;
    }
    if (complete) {
      packages = `${formatAmount(boxes)} ${boxes === 1 ? "caja" : "cajas"}`;
    }
  }

  return {
    variants,
    packages,
    total: sameUnit
      ? totalContentLabel(unit, totalAmount)
      : `${formatAmount(totalAmount)} en total`,
  };
}

export function formatStock(
  product: Pick<
    Product,
    "presentation" | "content_unit" | "content_amount" | "stock"
  >,
  quantity = product.stock,
): string {
  const description = describeStock(product, quantity);
  return [description.packages, description.perPackage, description.total]
    .filter(Boolean)
    .join(" · ");
}

export function packageQuantityLabel(
  product: Pick<
    Product,
    "presentation" | "content_unit" | "content_amount" | "stock"
  >,
  quantity: number,
): string {
  const description = describeStock(product, quantity);
  return description.packages ?? description.total;
}

export function withdrawnQuantityLabel(
  product: Pick<
    Product,
    "presentation" | "content_unit" | "content_amount" | "stock"
  >,
  quantity: number,
): string {
  const description = describeStock(product, quantity);
  if (product.presentation === "caja" && product.content_unit) {
    return description.total.replace(/ en total$/, "");
  }
  if (description.packages) {
    if (product.content_unit && description.total !== description.packages) {
      return description.total.replace(/ en total$/, "");
    }
    return description.packages;
  }
  if (product.content_unit === "kg") return `${description.total} kg`;
  if (product.content_unit === "litros") {
    return `${description.total} ${quantity === 1 ? "litro" : "litros"}`;
  }
  return `${description.total} ${quantity === 1 ? "unidad" : "unidades"}`;
}

export function productChoiceLabel(
  product: Pick<
    Product,
    | "numeric_code"
    | "code"
    | "description_es"
    | "presentation"
    | "content_unit"
    | "content_amount"
    | "electrode_diameter"
    | "electrode_type"
    | "electrode_length_cm"
  >,
): string {
  const packing = formatPresentation(product);
  const electrode = [
    product.electrode_diameter == null
      ? ""
      : `Ø ${product.electrode_diameter === 2 ? "2.0" : product.electrode_diameter === 4 ? "4.00" : product.electrode_diameter}`,
    product.electrode_type,
    product.electrode_length_cm == null ? "" : `${product.electrode_length_cm} cm`,
  ]
    .filter(Boolean)
    .join(" · ");
  return [
    product.numeric_code || product.code,
    product.description_es,
    electrode,
    packing,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function formatIntakeTotal(
  presentation: ProductPresentation,
  unit: PresentationUnit | "",
  total: number,
  contentAmount: number | null,
): string {
  if (presentation === "caja") {
    if (unit === "kg") return `${formatAmount(total)} kg`;
    return `${formatAmount(total)} ${total === 1 ? "unidad" : "unidades"}`;
  }
  if (isContainerPresentation(presentation)) {
    const noun = containerNoun(presentation, total);
    const content = contentLabel(unit || null, contentAmount);
    return content
      ? `${total} ${noun} · ${content} cada uno`
      : `${total} ${noun}`;
  }
  return String(total);
}
