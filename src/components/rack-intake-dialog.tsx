"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  Movement,
  Product,
  ProductPresentation,
  PresentationUnit,
  SlotOccupancy,
  WarehousePosition,
} from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import {
  CONTAINER_UNITS,
  INTAKE_BOX_UNITS,
  INTAKE_PRESENTATIONS,
  TAMBOR_LITERS,
  catalogProductKey,
  formatIntakeTotal,
  formatStock,
  groupCatalogProducts,
  intakeStockQuantity,
  isProductSketch,
  packingFromProduct,
  presentationDetails,
  productChoiceLabel,
} from "@/lib/presentation";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";
import { canWrite } from "@/lib/roles";
import { NewProductDialog } from "@/components/new-product-dialog";
import { ProductEditorDialog } from "@/components/product-editor-dialog";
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

type IntakeKind = "inicial" | "proveedor" | "devolucion" | "interno";
type HistoryItem = Movement & { product: Product };

type PackingDraft = {
  presentation: ProductPresentation | "";
  contentUnit: PresentationUnit | "";
  contentAmount: string;
  boxes: string;
  containers: string;
};

const EMPTY_PACKING: PackingDraft = {
  presentation: "",
  contentUnit: "",
  contentAmount: "",
  boxes: "",
  containers: "",
};

function Choice({
  name,
  checked,
  label,
  onSelect,
}: {
  name: string;
  checked: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <label
      className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
        checked ? "bg-[#0b1d22] text-white" : "bg-[#eef6f7] text-[#0b1d22]"
      }`}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        onChange={onSelect}
      />
      {label}
    </label>
  );
}

function packingTotal(draft: PackingDraft): {
  quantity: number;
  label: string;
} | null {
  if (!draft.presentation) return null;
  try {
    const packing = presentationDetails(
      draft.presentation,
      draft.presentation === "tambor" ? "litros" : draft.contentUnit,
      draft.presentation === "tambor" ? TAMBOR_LITERS : draft.contentAmount,
    );
    const quantity = intakeStockQuantity({
      presentation: draft.presentation,
      contentAmount: packing.content_amount,
      boxes: draft.boxes,
      containers: draft.containers,
    });
    return {
      quantity,
      label: formatIntakeTotal(
        draft.presentation,
        packing.content_unit,
        quantity,
        packing.content_amount,
      ),
    };
  } catch {
    return null;
  }
}

function PackingFields({
  draft,
  namePrefix,
  onChange,
}: {
  draft: PackingDraft;
  namePrefix: string;
  onChange: (next: PackingDraft) => void;
}) {
  const total = packingTotal(draft);

  return (
    <div className="space-y-3 rounded-2xl bg-[#f7fbfb] p-3">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">¿Cómo viene el producto?</legend>
        <div className="flex flex-wrap gap-2">
          {INTAKE_PRESENTATIONS.map((item) => (
            <Choice
              key={item.id}
              name={`${namePrefix}-presentation`}
              checked={draft.presentation === item.id}
              label={item.label}
              onSelect={() =>
                onChange({
                  ...EMPTY_PACKING,
                  presentation: item.id,
                  contentUnit: item.id === "tambor" ? "litros" : "",
                  contentAmount: item.id === "tambor" ? String(TAMBOR_LITERS) : "",
                })
              }
            />
          ))}
        </div>
      </fieldset>

      {draft.presentation === "caja" ? (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              ¿El producto se mide en unidades o en peso?
            </legend>
            <div className="flex flex-wrap gap-2">
              {INTAKE_BOX_UNITS.map((item) => (
                <Choice
                  key={item.id}
                  name={`${namePrefix}-box-unit`}
                  checked={draft.contentUnit === item.id}
                  label={item.label}
                  onSelect={() =>
                    onChange({ ...draft, contentUnit: item.id, contentAmount: "" })
                  }
                />
              ))}
            </div>
          </fieldset>
          {draft.contentUnit ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${namePrefix}-box-content`}>
                  {draft.contentUnit === "kg"
                    ? "Kg que contiene la caja"
                    : "Unidades que contiene la caja"}
                </Label>
                <Input
                  id={`${namePrefix}-box-content`}
                  inputMode="decimal"
                  value={draft.contentAmount}
                  onChange={(event) =>
                    onChange({ ...draft, contentAmount: event.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${namePrefix}-boxes`}>Cajas que se ingresan</Label>
                <Input
                  id={`${namePrefix}-boxes`}
                  inputMode="numeric"
                  value={draft.boxes}
                  onChange={(event) =>
                    onChange({ ...draft, boxes: event.target.value })
                  }
                />
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {draft.presentation === "balde" || draft.presentation === "bidon" ? (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              {draft.presentation === "balde"
                ? "¿El balde viene medido en litros o en kg?"
                : "¿El bidón viene medido en litros o en kg?"}
            </legend>
            <div className="flex flex-wrap gap-2">
              {CONTAINER_UNITS.map((item) => (
                <Choice
                  key={item.id}
                  name={`${namePrefix}-container-unit`}
                  checked={draft.contentUnit === item.id}
                  label={item.label}
                  onSelect={() =>
                    onChange({ ...draft, contentUnit: item.id, contentAmount: "" })
                  }
                />
              ))}
            </div>
          </fieldset>
          {draft.contentUnit ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${namePrefix}-container-content`}>
                  {draft.contentUnit === "kg"
                    ? `Kg por ${draft.presentation === "balde" ? "balde" : "bidón"}`
                    : `Litros por ${draft.presentation === "balde" ? "balde" : "bidón"}`}
                </Label>
                <Input
                  id={`${namePrefix}-container-content`}
                  inputMode="decimal"
                  value={draft.contentAmount}
                  onChange={(event) =>
                    onChange({ ...draft, contentAmount: event.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${namePrefix}-containers`}>
                  {draft.presentation === "balde"
                    ? "Baldes que se ingresan"
                    : "Bidones que se ingresan"}
                </Label>
                <Input
                  id={`${namePrefix}-containers`}
                  inputMode="numeric"
                  value={draft.containers}
                  onChange={(event) =>
                    onChange({ ...draft, containers: event.target.value })
                  }
                />
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {draft.presentation === "tambor" ? (
        <div className="space-y-3">
          <p className="text-sm text-[#0b1d22]">Cada tambor trae 200 litros.</p>
          <div className="space-y-1.5">
            <Label htmlFor={`${namePrefix}-drums`}>Tambores que se ingresan</Label>
            <Input
              id={`${namePrefix}-drums`}
              inputMode="numeric"
              value={draft.containers}
              onChange={(event) =>
                onChange({ ...draft, containers: event.target.value })
              }
            />
          </div>
        </div>
      ) : null}

      {total ? (
        <p className="text-sm font-medium text-[#1f6f78]">
          Total ingresado: {total.label}
        </p>
      ) : null}
    </div>
  );
}

function ProductPicker({
  products,
  selected,
  onSelect,
  onCreate,
}: {
  products: Product[];
  selected: Product | null;
  onSelect: (product: Product | null) => void;
  onCreate: (query: string) => void;
}) {
  const [query, setQuery] = useState(selected?.description_es ?? "");
  const groupedMatches = useMemo(() => {
    if (selected || !productSearchReady(query)) return [];
    return groupCatalogProducts(
      products.filter((product) => matchesProductSearch(product, query)),
    ).slice(0, 8);
  }, [products, query, selected]);
  const packingVariants = useMemo(() => {
    if (!selected) return [];
    const key = catalogProductKey(selected);
    return (
      groupCatalogProducts(
        products.filter((product) => catalogProductKey(product) === key),
      )[0] ?? [selected]
    );
  }, [products, selected]);

  return (
    <div className="space-y-2">
      <Label htmlFor="rack-intake-product">Producto</Label>
      <Input
        id="rack-intake-product"
        value={query}
        placeholder={PRODUCT_SEARCH_PLACEHOLDER}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          if (selected && next !== selected.description_es) onSelect(null);
        }}
      />
      {selected ? (
        <p className="text-sm text-[#1f6f78]">
          {productChoiceLabel(selected)}
        </p>
      ) : null}
      {selected ? (
        <PackingOptionPicker
          name="rack-intake-packing"
          variants={packingVariants}
          selectedId={selected.id}
          onSelect={onSelect}
        />
      ) : null}
      {groupedMatches.length > 0 ? (
        <ul className="overflow-hidden rounded-2xl border border-[#d7e4e7]">
          {groupedMatches.map((group) => {
            const product = group[0];
            if (!product) return null;
            return (
              <li key={group.map((entry) => entry.id).join("-")}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-[#f3f8f9]"
                  onClick={() => {
                    onSelect(product);
                    setQuery(product.description_es);
                  }}
                >
                  <span className="block font-medium text-[#0b1d22]">
                    {product.description_es}
                  </span>
                  <span className="text-xs text-[#5d7479]">
                    {product.numeric_code || product.code}
                    {group.length > 1
                      ? ` · ${group.length} opciones de caja`
                      : ` · ${productChoiceLabel(product)} · ${formatStock(product)}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!selected && productSearchReady(query) && groupedMatches.length === 0 ? (
        <Button type="button" variant="outline" onClick={() => onCreate(query)}>
          Agregar producto
        </Button>
      ) : null}
    </div>
  );
}

function packingFromSelection(product: Product | null): PackingDraft {
  if (!product?.presentation) return EMPTY_PACKING;
  return {
    ...EMPTY_PACKING,
    ...packingFromProduct(product),
  };
}

function emptySiblingLine(product: Product | null): PackingDraft {
  const base = packingFromSelection(product);
  return {
    ...base,
    contentAmount: "",
    boxes: "",
    containers: "",
  };
}

function packingPayload(draft: PackingDraft) {
  const packingDetails = presentationDetails(
    draft.presentation || null,
    draft.presentation === "tambor" ? "litros" : draft.contentUnit,
    draft.presentation === "tambor" ? TAMBOR_LITERS : draft.contentAmount,
  );
  intakeStockQuantity({
    presentation: draft.presentation as ProductPresentation,
    contentAmount: packingDetails.content_amount,
    boxes: draft.boxes,
    containers: draft.containers,
  });
  return {
    presentation: draft.presentation,
    content_unit: packingDetails.content_unit,
    content_amount: packingDetails.content_amount,
    boxes: draft.boxes,
    containers: draft.containers,
  };
}

export function RackIntakeDialog({
  open,
  slot,
  rackName,
  products,
  user,
  onOpenChange,
}: {
  open: boolean;
  slot: SlotOccupancy | null;
  rackName: string;
  products: Product[];
  user: SessionUser;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<IntakeKind | null>(null);
  const [catalog, setCatalog] = useState(products);
  const [product, setProduct] = useState<Product | null>(null);
  const [packingLines, setPackingLines] = useState<PackingDraft[]>([
    EMPTY_PACKING,
  ]);
  const [proveedor, setProveedor] = useState("");
  const [remitoFecha, setRemitoFecha] = useState("");
  const [remitoDetalle, setRemitoDetalle] = useState("");
  const [fromId, setFromId] = useState("");
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [movements, setMovements] = useState<HistoryItem[]>([]);
  const [relatedId, setRelatedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [completingSketch, setCompletingSketch] = useState(false);

  const locationId = slot ? `rack:${slot.slot.id}` : "";
  const locationLabel = slot
    ? `${rackName} · P${slot.slot.position}`
    : rackName;
  const related = movements.find((item) => item.id === relatedId) ?? null;
  const occupiedOrigins = positions.filter(
    (position) => position.quantity > 0 && position.id !== locationId,
  );

  useEffect(() => {
    setCatalog(products);
  }, [products]);

  useEffect(() => {
    if (!open) {
      setKind(null);
      setProduct(null);
      setPackingLines([EMPTY_PACKING]);
      setProveedor("");
      setRemitoFecha("");
      setRemitoDetalle("");
      setFromId("");
      setRelatedId("");
      setError(null);
      setCompletingSketch(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || kind !== "devolucion") return;
    let cancelled = false;
    fetch("/api/movements")
      .then((response) => response.json())
      .then((body: HistoryItem[]) => {
        if (!cancelled) {
          setMovements(
            Array.isArray(body)
              ? body.filter((item) => item.movement_type === "salida")
              : [],
          );
        }
      })
      .catch(() => {
        if (!cancelled) setMovements([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, kind]);

  useEffect(() => {
    const productId = kind === "devolucion" ? related?.product_id : product?.id;
    if (!productId || kind !== "interno") {
      setPositions([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/positions?productId=${encodeURIComponent(productId)}`)
      .then((response) => response.json())
      .then((body: WarehousePosition[]) => {
        if (!cancelled) setPositions(Array.isArray(body) ? body : []);
      })
      .catch(() => {
        if (!cancelled) setPositions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, product?.id, related?.product_id]);

  if (!canWrite(user.role)) return null;

  async function submit() {
    if (!slot) return;
    const selectedProduct =
      kind === "devolucion" ? related?.product ?? null : product;
    if (!selectedProduct) {
      setError("Elegí un producto");
      return;
    }
    if (isProductSketch(selectedProduct)) {
      setError(
        "Completá el envase y la presentación del producto antes de cargar unidades.",
      );
      return;
    }
    let packedItems;
    try {
      packedItems = packingLines.map((line) => packingPayload(line));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Completá la presentación",
      );
      return;
    }
    const packingDetails = packedItems[0];
    if (!packingDetails) {
      setError("Completá la presentación");
      return;
    }
    if (kind === "interno" && !fromId) {
      setError("Elegí el lugar de origen");
      return;
    }
    if (kind === "devolucion" && !related) {
      setError("Elegí el movimiento a devolver");
      return;
    }

    setPending(true);
    setError(null);
    const payload =
      kind === "interno"
        ? {
            movement_type: "interno",
            product_id: selectedProduct.id,
            from_location_id: fromId,
            to_location_id: locationId,
            presentation: packingDetails.presentation,
            content_unit: packingDetails.content_unit,
            content_amount: packingDetails.content_amount,
            boxes: packingDetails.boxes,
            containers: packingDetails.containers,
          }
        : kind === "devolucion"
          ? {
              movement_type: "devolucion",
              related_movement_id: related?.id,
              location_id: locationId,
              location_label: locationLabel,
              presentation: packingDetails.presentation,
              content_unit: packingDetails.content_unit,
              content_amount: packingDetails.content_amount,
              boxes: packingDetails.boxes,
              containers: packingDetails.containers,
            }
          : {
              movement_type: "entrada",
              inbound_kind: kind === "inicial" ? "inicial" : "proveedor",
              location_id: locationId,
              location_label: locationLabel,
              proveedor_nombre: kind === "proveedor" ? proveedor : "",
              remito_fecha: kind === "proveedor" ? remitoFecha : "",
              remito_detalle: kind === "proveedor" ? remitoDetalle : "",
              movimiento_comentario:
                kind === "inicial" ? "Ingreso inicial" : "",
              items: packedItems.map((item) => ({
                product_id: selectedProduct.id,
                ...item,
              })),
            };

    const response = await fetch("/api/movements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error ?? "No se pudo registrar el ingreso");
      return;
    }
    onOpenChange(false);
    router.refresh();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ingresar productos</DialogTitle>
            <DialogDescription>
              {slot
                ? `${rackName} · Posición ${slot.slot.position}`
                : "Elegí el tipo de ingreso"}
            </DialogDescription>
          </DialogHeader>

          {!kind ? (
            <div className="grid gap-2">
              <Button type="button" onClick={() => setKind("inicial")}>
                Ingreso inicial
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKind("proveedor")}
              >
                Ingreso de proveedor
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKind("devolucion")}
              >
                Devolución de un movimiento
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKind("interno")}
              >
                Movimiento interno
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setKind(null);
                  setError(null);
                }}
              >
                Volver al menú
              </Button>

              {kind === "inicial" ? (
                <p className="text-sm text-[#5d7479]">
                  Carga el stock inicial de este producto en la posición, sin
                  remito ni movimiento desde otro lugar.
                </p>
              ) : null}

              {kind === "proveedor" ? (
                <div className="space-y-3 rounded-2xl border border-[#e7eff1] bg-[#f7fbfc] p-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="rack-proveedor">Nombre del proveedor</Label>
                    <Input
                      id="rack-proveedor"
                      value={proveedor}
                      onChange={(event) => setProveedor(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rack-remito-fecha">Fecha del remito</Label>
                    <Input
                      id="rack-remito-fecha"
                      type="date"
                      value={remitoFecha}
                      onChange={(event) => setRemitoFecha(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rack-remito-detalle">Detalle del remito</Label>
                    <Input
                      id="rack-remito-detalle"
                      value={remitoDetalle}
                      onChange={(event) => setRemitoDetalle(event.target.value)}
                    />
                  </div>
                </div>
              ) : null}

              {kind === "devolucion" ? (
                <div className="space-y-2">
                  <Label htmlFor="rack-related-movement">Movimiento a devolver</Label>
                  <select
                    id="rack-related-movement"
                    className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
                    value={relatedId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setRelatedId(nextId);
                      const next =
                        movements.find((item) => item.id === nextId) ?? null;
                      setPackingLines([
                        packingFromSelection(next?.product ?? null),
                      ]);
                    }}
                  >
                    <option value="">Elegí una salida</option>
                    {movements.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.product.description_es} · {item.quantity} ·{" "}
                        {item.location_label || "sin ubicación"}
                      </option>
                    ))}
                  </select>
                  {related ? (
                    <p className="text-sm text-[#5d7479]">
                      Producto: {related.product.description_es}
                    </p>
                  ) : null}
                </div>
              ) : (
                <ProductPicker
                  products={catalog}
                  selected={product}
                  onSelect={(next) => {
                    setProduct(next);
                    setPackingLines([packingFromSelection(next)]);
                    setFromId("");
                    setError(null);
                  }}
                  onCreate={(query) => {
                    setCreateName(query);
                    setCreateOpen(true);
                  }}
                />
              )}

              {kind === "interno" && product ? (
                <div className="space-y-2">
                  <Label htmlFor="rack-from-location">Lugar de origen</Label>
                  <select
                    id="rack-from-location"
                    className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
                    value={fromId}
                    onChange={(event) => setFromId(event.target.value)}
                  >
                    <option value="">Elegí de dónde sale</option>
                    {occupiedOrigins.map((position) => (
                      <option key={position.id} value={position.id}>
                        {position.group} · {position.label} ·{" "}
                        {formatStock(product, position.quantity)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {(kind === "devolucion" ? related?.product : product) &&
              isProductSketch(
                (kind === "devolucion" ? related?.product : product) as Product,
              ) ? (
                <div className="space-y-3 rounded-2xl bg-[#fff7f2] p-3">
                  <p className="text-sm text-[#c45c26]">
                    Este producto todavía es un boceto. Completá el envase y la
                    presentación antes de cargar unidades.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => setCompletingSketch(true)}
                  >
                    Completar envase y presentación
                  </Button>
                </div>
              ) : null}

              {(kind === "devolucion" ? related : product) &&
              !isProductSketch(
                (kind === "devolucion"
                  ? related?.product
                  : product) as Product,
              ) ? (
                <div className="space-y-3">
                  {packingLines.map((line, index) => (
                    <div key={`packing-${index}`} className="space-y-2">
                      {packingLines.length > 1 ? (
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-[#0b1d22]">
                            Cajas {index + 1}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() =>
                              setPackingLines((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index),
                              )
                            }
                          >
                            Quitar
                          </Button>
                        </div>
                      ) : null}
                      <PackingFields
                        draft={line}
                        namePrefix={`rack-intake-${index}`}
                        onChange={(next) =>
                          setPackingLines((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? next : item,
                            ),
                          )
                        }
                      />
                    </div>
                  ))}
                  {kind !== "devolucion" && kind !== "interno" ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() =>
                        setPackingLines((current) => [
                          ...current,
                          emptySiblingLine(product),
                        ])
                      }
                    >
                      Agregar cajas con otra cantidad
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
              <Button type="button" disabled={pending} onClick={() => void submit()}>
                {pending ? "Guardando…" : "Confirmar ingreso"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <NewProductDialog
        open={createOpen}
        initialName={createName}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setCatalog((current) => [created, ...current]);
          setProduct(created);
          setPackingLines([packingFromSelection(created)]);
          setCreateOpen(false);
        }}
      />
      <ProductEditorDialog
        open={completingSketch}
        product={
          (kind === "devolucion" ? related?.product : product) ?? null
        }
        onOpenChange={setCompletingSketch}
        onSaved={(saved) => {
          setCatalog((current) =>
            current.some((item) => item.id === saved.id)
              ? current.map((item) => (item.id === saved.id ? saved : item))
              : [...current, saved],
          );
          if (kind === "devolucion") {
            setMovements((current) =>
              current.map((item) =>
                item.product.id === saved.id
                  ? { ...item, product: saved }
                  : item,
              ),
            );
          } else {
            setProduct(saved);
          }
          setPackingLines([packingFromSelection(saved)]);
          setError(null);
          setCompletingSketch(false);
          router.refresh();
        }}
      />
    </>
  );
}
