"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { Product, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import {
  catalogProductKey,
  groupCatalogProducts,
  productChoiceLabel,
} from "@/lib/presentation";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import {
  MovementConfirmDialog,
  type MovementDetailLine,
} from "@/components/movement-confirm-dialog";
import { ProductEditorDialog } from "@/components/product-editor-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  matchesProductSearch,
  PRODUCT_SEARCH_HINT,
  PRODUCT_SEARCH_PLACEHOLDER,
  productSearchReady,
} from "@/lib/product-search";

type Operator = {
  identity_sub: string;
  display_name: string;
  role: string;
  role_label: string;
};

type ToastMessage = {
  title: string;
  body: string;
};

type PendingMovement = {
  lines: MovementDetailLine[];
  locationLabel: string;
  total: number;
  body: Record<string, unknown>;
};

const OUTBOUND_LABEL = {
  ferreteria: "Stock de la ferretería",
  cliente: "Cliente",
  sucursal: "Envío a otra sucursal",
  consumo_interno: "Consumo interno",
} as const;

function positiveInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function matchesProduct(product: Product, query: string): boolean {
  return matchesProductSearch(product, query);
}

export function ProductMovementForm({
  product,
  products,
  user,
  onDone,
  onProductChange,
}: {
  product: Product;
  products: Product[];
  user: SessionUser;
  onDone: (stock: number) => void;
  onProductChange: (product: Product) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [movementType, setMovementType] = useState<"entrada" | "salida">(
    "entrada",
  );
  const [inBoxes, setInBoxes] = useState(false);
  const [boxes, setBoxes] = useState("1");
  const [perBox, setPerBox] = useState("1");
  const [totalInput, setTotalInput] = useState("1");
  const [productQuery, setProductQuery] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [positionsLoading, setPositionsLoading] = useState(true);
  const [placeKey, setPlaceKey] = useState("");
  const [locationId, setLocationId] = useState("");
  const [palletNumber, setPalletNumber] = useState("");
  const [operators, setOperators] = useState<Operator[]>([]);
  const [personSub, setPersonSub] = useState(user.sub ?? "");
  const [inboundKind, setInboundKind] = useState<
    "proveedor" | "inicial" | "otro"
  >("proveedor");
  const [outboundKind, setOutboundKind] = useState<
    "ferreteria" | "cliente" | "sucursal" | "consumo_interno"
  >("ferreteria");
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingMovement, setPendingMovement] = useState<PendingMovement | null>(
    null,
  );

  const boxCount = positiveInt(boxes);
  const unitsPerBox = positiveInt(perBox);
  const total = inBoxes
    ? boxCount != null && unitsPerBox != null
      ? boxCount * unitsPerBox
      : null
    : positiveInt(totalInput);
  const productMatches = useMemo(() => {
    if (!productSearchReady(productQuery)) return [];
    return groupCatalogProducts(
      products.filter((item) => matchesProduct(item, productQuery)),
    ).slice(0, 8);
  }, [productQuery, products]);
  const packingVariants = useMemo(() => {
    const key = catalogProductKey(product);
    return (
      groupCatalogProducts(
        products.filter((item) => catalogProductKey(item) === key),
      )[0] ?? [product]
    );
  }, [product, products]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    setPositionsLoading(true);
    Promise.all([
      fetch(
        `/api/positions?productId=${encodeURIComponent(product.id)}`,
      ).then((r) => r.json()),
      fetch("/api/operators").then((r) => r.json()),
    ])
      .then(([locs, ops]) => {
        if (cancelled) return;
        setPositions(Array.isArray(locs) ? locs : []);
        const opList = Array.isArray(ops) ? (ops as Operator[]) : [];
        setOperators(opList);
        if (user.sub && canWrite(user.role)) {
          setPersonSub(user.sub);
        } else if (opList[0]) {
          setPersonSub(opList[0].identity_sub);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPositions([]);
          setOperators([]);
        }
      })
      .finally(() => {
        if (!cancelled) setPositionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id, user.sub, user.role, refreshKey]);

  const visiblePositions = useMemo(() => {
    if (movementType === "salida") {
      return positions.filter((position) => position.quantity > 0);
    }
    return positions;
  }, [movementType, positions]);

  const places = useMemo(() => {
    const racks = new Map<string, { key: string; label: string }>();
    const shelves = new Map<string, { key: string; label: string }>();
    let hasPlaya = false;
    for (const position of visiblePositions) {
      if (position.kind === "playa") {
        hasPlaya = true;
        continue;
      }
      const bucket = position.kind === "rack" ? racks : shelves;
      if (!bucket.has(position.group)) {
        bucket.set(position.group, {
          key: `${position.kind}:${position.group}`,
          label: position.group,
        });
      }
    }
    return {
      racks: [...racks.values()],
      shelves: [...shelves.values()],
      showPlaya: movementType === "entrada" || hasPlaya,
    };
  }, [movementType, visiblePositions]);

  const selectedPlace = useMemo(() => {
    if (placeKey === "playa") {
      return places.showPlaya
        ? { key: "playa", kind: "playa" as const, label: "Playa" }
        : null;
    }
    const rack = places.racks.find((place) => place.key === placeKey);
    if (rack) return { ...rack, kind: "rack" as const };
    const shelf = places.shelves.find((place) => place.key === placeKey);
    if (shelf) return { ...shelf, kind: "shelf" as const };
    return null;
  }, [placeKey, places]);

  const placePositions = useMemo(() => {
    if (!selectedPlace || selectedPlace.kind === "playa") return [];
    return visiblePositions.filter(
      (position) =>
        position.kind === selectedPlace.kind &&
        position.group === selectedPlace.label,
    );
  }, [selectedPlace, visiblePositions]);

  const playaPositions = useMemo(
    () => visiblePositions.filter((position) => position.kind === "playa"),
    [visiblePositions],
  );

  useEffect(() => {
    setPlaceKey((current) => {
      if (current === "playa") return places.showPlaya ? current : "";
      if (
        places.racks.some((place) => place.key === current) ||
        places.shelves.some((place) => place.key === current)
      ) {
        return current;
      }
      return "";
    });
  }, [places]);

  useEffect(() => {
    if (!selectedPlace || selectedPlace.kind === "playa") return;
    setLocationId((current) => {
      if (placePositions.some((position) => position.id === current)) {
        return current;
      }
      if (movementType === "salida") return placePositions[0]?.id ?? "";
      return "";
    });
  }, [movementType, placePositions, selectedPlace]);

  const selectedPerson = useMemo(() => {
    return (
      operators.find((op) => op.identity_sub === personSub) ?? {
        identity_sub: user.sub ?? "",
        display_name: user.name,
        role: user.role,
        role_label: ROLE_LABELS[user.role],
      }
    );
  }, [operators, personSub, user]);

  const normalizedPallet = palletNumber.trim();
  const selectedPosition =
    selectedPlace?.kind === "playa"
      ? movementType === "salida"
        ? playaPositions.find(
            (position) => position.id === `playa:${normalizedPallet}`,
          )
        : /^\d{1,12}$/.test(normalizedPallet)
          ? {
              id: `playa:${normalizedPallet}`,
              kind: "playa" as const,
              group: "Playa",
              label: `Pallet ${normalizedPallet}`,
              quantity: 0,
              pickupPriority: null,
            }
          : undefined
      : placePositions.find((position) => position.id === locationId);

  function textField(formData: FormData, name: string) {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  }

  function onSubmit(formData: FormData) {
    setError(null);

    if (total == null || total > 1_000_000) {
      setError(
        inBoxes
          ? "Ingresá la cantidad de cajas y la cantidad por caja"
          : "Ingresá la cantidad total",
      );
      return;
    }
    if (!selectedPosition) {
      setError(
        selectedPlace?.kind === "playa"
          ? "Ingresá el número de pallet"
          : movementType === "entrada"
            ? "Elegí el lugar y después la posición"
            : "No hay ubicaciones con este producto para seleccionar",
      );
      return;
    }

    const locationLabel = `${selectedPosition.group} · ${selectedPosition.label}`;
    const comment = textField(formData, "movimiento_comentario");
    const cliente = textField(formData, "cliente_nombre");
    const remitoNumero = textField(formData, "remito_numero");
    const remitoFecha = textField(formData, "remito_fecha");
    const remitoDetalle = textField(formData, "remito_detalle");
    const proveedorNombre = textField(formData, "proveedor_nombre");
    const lines: MovementDetailLine[] = [
      {
        label: "Tipo",
        value: movementType === "entrada" ? "Entrada" : "Salida",
      },
      {
        label: "Producto",
        value: productChoiceLabel(product),
      },
      { label: "Cantidad", value: String(total) },
      { label: "Lugar", value: locationLabel },
      { label: "Persona", value: selectedPerson.display_name },
    ];
    if (movementType === "entrada") {
      lines.push({
        label: "Ingreso",
        value:
          inboundKind === "proveedor"
            ? "Ingreso de proveedor"
            : inboundKind === "inicial"
              ? "Ingreso inicial"
              : "Otro tipo de ingreso",
      });
      if (proveedorNombre) {
        lines.push({ label: "Proveedor", value: proveedorNombre });
      }
      if (remitoNumero) lines.push({ label: "Remito", value: remitoNumero });
      if (remitoFecha) lines.push({ label: "Fecha del remito", value: remitoFecha });
      if (remitoDetalle) lines.push({ label: "Detalle", value: remitoDetalle });
    } else {
      lines.push({
        label: "Destino",
        value: OUTBOUND_LABEL[outboundKind],
      });
      if (cliente) lines.push({ label: "Cliente", value: cliente });
    }
    if (comment) lines.push({ label: "Comentarios", value: comment });

    setPendingMovement({
      lines,
      locationLabel,
      total,
      body: {
        movement_type: movementType,
        product_id: product.id,
        quantity: total,
        person_name: selectedPerson.display_name,
        person_role: selectedPerson.role_label,
        person_sub: selectedPerson.identity_sub,
        location_id: selectedPosition.id,
        location_label: locationLabel,
        inbound_kind: movementType === "entrada" ? inboundKind : null,
        proveedor_nombre: formData.get("proveedor_nombre"),
        remito_fecha: formData.get("remito_fecha"),
        remito_numero: formData.get("remito_numero"),
        remito_detalle: formData.get("remito_detalle"),
        outbound_kind: movementType === "salida" ? outboundKind : null,
        cliente_nombre: formData.get("cliente_nombre"),
        movimiento_comentario: formData.get("movimiento_comentario"),
      },
    });
  }

  function confirmMovement() {
    if (!pendingMovement) return;
    const current = pendingMovement;
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(current.body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPendingMovement(null);
        setError(data.error || "No se pudo registrar el movimiento");
        return;
      }
      const nextStock =
        movementType === "entrada"
          ? product.stock + current.total
          : product.stock - current.total;
      onDone(nextStock);
      setBoxes("1");
      setPerBox("1");
      setTotalInput("1");
      setInBoxes(false);
      setRefreshKey((value) => value + 1);
      setPendingMovement(null);
      const units = countLabel(current.total, "unidad", "unidades");
      if (movementType === "entrada") {
        setToast({
          title: "Producto agregado",
          body: `Se ${current.total === 1 ? "agregó" : "agregaron"} ${units} de ${product.description_es} en ${current.locationLabel}.`,
        });
      } else {
        setToast({
          title: "Salida registrada",
          body: `Se registró la salida de ${units} de ${product.description_es} desde ${current.locationLabel}.`,
        });
      }
    });
  }

  const destinationReady =
    !positionsLoading &&
    (movementType === "salida" ? visiblePositions.length > 0 : positions.length > 0);

  return (
    <>
    <form
      action={onSubmit}
      className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
    >
      <h3 className="font-heading text-xl text-[#0b1d22]">
        Registrar movimiento
      </h3>
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <Label htmlFor="panel_product_search">Producto</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditorOpen(true)}
          >
            Nuevo producto
          </Button>
        </div>
        <Input
          id="panel_product_search"
          value={productQuery}
          onChange={(event) => setProductQuery(event.target.value)}
          placeholder={PRODUCT_SEARCH_PLACEHOLDER}
        />
        {!productSearchReady(productQuery) ? (
          <p className="text-sm text-[#5d7479]">{PRODUCT_SEARCH_HINT}</p>
        ) : null}
        {productSearchReady(productQuery) ? (
          productMatches.length === 0 ? (
            <p className="text-sm text-[#5d7479]">
              No hay coincidencias. Si es un producto nuevo, usá el botón de
              arriba.
            </p>
          ) : (
            <ul className="overflow-hidden rounded-xl border border-[#d7e4e7]">
              {productMatches.map((group) => {
                const item = group[0];
                if (!item) return null;
                const stock = group.reduce(
                  (sum, entry) => sum + Math.max(0, entry.stock),
                  0,
                );
                return (
                  <li key={group.map((entry) => entry.id).join("-")}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[#f7fbfc]"
                      onClick={() => {
                        onProductChange(item);
                        setProductQuery("");
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-[#0b1d22]">
                          {item.description_es}
                        </span>
                        <span className="block text-xs text-[#5d7479]">
                          {group.length > 1
                            ? `${item.numeric_code || item.code} · ${group.length} opciones de caja`
                            : productChoiceLabel(item)}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-[#1f6f78]">
                        Stock {stock}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : null}
        <p className="text-sm text-[#5d7479]">
          Seleccionado:{" "}
          <span className="font-medium text-[#0b1d22]">
            {productChoiceLabel(product)}
          </span>
        </p>
        <PackingOptionPicker
          name="movement-packing"
          variants={packingVariants}
          selectedId={product.id}
          onSelect={onProductChange}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="panel_movement_type">Tipo</Label>
          <select
            id="panel_movement_type"
            name="movement_type"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={movementType}
            onChange={(e) => {
              setMovementType(e.target.value === "salida" ? "salida" : "entrada");
              setError(null);
            }}
          >
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="panel_person">Persona a cargo</Label>
          <select
            id="panel_person"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={personSub}
            onChange={(e) => setPersonSub(e.target.value)}
            required
          >
            {operators.length === 0 ? (
              <option value={user.sub ?? ""}>
                {user.name} · {ROLE_LABELS[user.role]}
              </option>
            ) : (
              operators.map((op) => (
                <option key={op.identity_sub} value={op.identity_sub}>
                  {op.display_name} · {op.role_label}
                </option>
              ))
            )}
          </select>
          {canWrite(user.role) ? (
            <p className="text-xs text-[#5d7479]">
              Por defecto: usuario de la sesión ({user.name})
            </p>
          ) : null}
        </div>

        <div className="space-y-3 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm text-[#0b1d22]">
            <input
              type="checkbox"
              checked={inBoxes}
              onChange={(event) => setInBoxes(event.target.checked)}
              className="size-4 accent-[#1f6f78]"
            />
            Viene en cajas
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="panel_boxes">Cantidad de cajas</Label>
              <Input
                id="panel_boxes"
                name="boxes"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={boxes}
                onChange={(e) => setBoxes(e.target.value)}
                disabled={!inBoxes}
                required={inBoxes}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="panel_per_box">Cantidad por caja</Label>
              <Input
                id="panel_per_box"
                name="per_box"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={perBox}
                onChange={(e) => setPerBox(e.target.value)}
                disabled={!inBoxes}
                required={inBoxes}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="panel_quantity_total">Cantidad total</Label>
              {inBoxes ? (
                <div
                  id="panel_quantity_total"
                  className="flex h-8 items-center rounded-lg border border-[#d7e4e7] bg-[#f7fbfc] px-2.5 text-sm font-medium text-[#0b1d22]"
                >
                  {total == null
                    ? "—"
                    : countLabel(total, "unidad", "unidades")}
                </div>
              ) : (
                <Input
                  id="panel_quantity_total"
                  name="quantity"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={totalInput}
                  onChange={(event) => setTotalInput(event.target.value)}
                  required
                />
              )}
            </div>
          </div>
          <p className="text-xs text-[#5d7479]">
            {inBoxes
              ? boxCount != null && unitsPerBox != null
                ? `${countLabel(boxCount, "caja", "cajas")} × ${unitsPerBox} u. = ${countLabel(boxCount * unitsPerBox, "unidad", "unidades")}`
                : "Completá cajas y unidades por caja para ver la cantidad total."
              : "Si no viene en cajas, ingresá la cantidad total de unidades."}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="panel_place">
            {movementType === "entrada" ? "Destino" : "Ubicación"}
          </Label>
          <select
            id="panel_place"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={placeKey}
            onChange={(event) => {
              setPlaceKey(event.target.value);
              setLocationId("");
              setPalletNumber("");
            }}
            required
            disabled={positionsLoading || !destinationReady}
          >
            {positionsLoading ? (
              <option value="">Cargando lugares…</option>
            ) : movementType === "salida" &&
              places.racks.length === 0 &&
              places.shelves.length === 0 &&
              !places.showPlaya ? (
              <option value="">Sin lugares con este producto</option>
            ) : (
              <>
                <option value="">
                  Elegí un rack, una estantería o playa
                </option>
                {places.racks.length > 0 ? (
                  <optgroup label="Racks">
                    {places.racks.map((place) => (
                      <option key={place.key} value={place.key}>
                        {place.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {places.shelves.length > 0 ? (
                  <optgroup label="Estanterías">
                    {places.shelves.map((place) => (
                      <option key={place.key} value={place.key}>
                        {place.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {places.showPlaya ? (
                  <option value="playa">Playa (sin lugar asignado)</option>
                ) : null}
              </>
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          {selectedPlace?.kind === "playa" ? (
            <>
              <Label htmlFor="panel_pallet">Número de pallet</Label>
              {movementType === "salida" ? (
                <select
                  id="panel_pallet"
                  className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
                  value={normalizedPallet}
                  onChange={(event) => setPalletNumber(event.target.value)}
                  required
                >
                  <option value="">Elegí el pallet</option>
                  {playaPositions.map((position) => (
                    <option
                      key={position.id}
                      value={position.id.slice("playa:".length)}
                    >
                      {position.label} ({position.quantity} u.)
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id="panel_pallet"
                  inputMode="numeric"
                  value={palletNumber}
                  placeholder="Ej: 14"
                  onChange={(event) =>
                    setPalletNumber(event.target.value.replace(/\D/g, ""))
                  }
                  required
                />
              )}
            </>
          ) : (
            <>
              <Label htmlFor="panel_location">Posición</Label>
              <select
                id="panel_location"
                className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
                value={locationId}
                onChange={(event) => setLocationId(event.target.value)}
                required
                disabled={!selectedPlace || placePositions.length === 0}
              >
                {!selectedPlace ? (
                  <option value="">Primero elegí el lugar</option>
                ) : (
                  <>
                    {movementType === "entrada" ? (
                      <option value="">Elegí la posición</option>
                    ) : null}
                    {placePositions.map((position) => (
                      <option key={position.id} value={position.id}>
                        {position.label}
                        {position.quantity > 0
                          ? ` (${position.quantity} u.)`
                          : ""}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </>
          )}
          <p className="text-xs text-[#5d7479]">
            {selectedPlace?.kind === "playa"
              ? "La playa no tiene lugar asignado. Indicá el número de pallet."
              : movementType === "entrada"
                ? "Después elegís la posición de ese rack o estantería."
                : "Solo se listan las posiciones que tienen este producto."}
          </p>
        </div>
      </div>

      {movementType === "entrada" ? (
        <div className="space-y-3 rounded-2xl border border-[#e7eff1] bg-[#f7fbfc] p-4">
          <div className="space-y-1.5">
            <Label htmlFor="inbound_kind">Tipo de ingreso</Label>
            <select
              id="inbound_kind"
              className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
              value={inboundKind}
              onChange={(e) =>
                setInboundKind(
                  e.target.value === "otro"
                    ? "otro"
                    : e.target.value === "inicial"
                      ? "inicial"
                      : "proveedor",
                )
              }
            >
              <option value="inicial">Ingreso inicial</option>
              <option value="proveedor">Ingreso de proveedor (remito)</option>
              <option value="otro">Otro tipo de ingreso</option>
            </select>
          </div>
          {inboundKind === "proveedor" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <p className="text-xs text-[#5d7479] sm:col-span-2">
                Los datos del remito son opcionales y se pueden completar después.
              </p>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="proveedor_nombre">Nombre del proveedor</Label>
                <Input
                  id="proveedor_nombre"
                  name="proveedor_nombre"
                  placeholder="Proveedor"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="remito_fecha">Fecha del remito</Label>
                <Input id="remito_fecha" name="remito_fecha" type="date" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="remito_numero">Número de remito</Label>
                <Input
                  id="remito_numero"
                  name="remito_numero"
                  placeholder="Ej: R-45821"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="remito_detalle">Detalle del remito</Label>
                <Input
                  id="remito_detalle"
                  name="remito_detalle"
                  placeholder="Descripción según remito"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="movimiento_comentario_in">Comentarios</Label>
              <Input
                id="movimiento_comentario_in"
                name="movimiento_comentario"
                placeholder="Motivo u observaciones del ingreso"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-[#e7eff1] bg-[#fffbf0] p-4">
          <div className="space-y-1.5">
            <Label htmlFor="outbound_kind">Destino de la salida</Label>
            <select
              id="outbound_kind"
              className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm"
              value={outboundKind}
              onChange={(e) =>
                setOutboundKind(
                  e.target.value as
                    | "ferreteria"
                    | "cliente"
                    | "sucursal"
                    | "consumo_interno",
                )
              }
            >
              <option value="ferreteria">Stock de la ferretería</option>
              <option value="cliente">Cliente</option>
              <option value="sucursal">Envío a otra sucursal</option>
              <option value="consumo_interno">Consumo interno</option>
            </select>
          </div>
          {outboundKind === "cliente" ? (
            <div className="space-y-1.5">
              <Label htmlFor="cliente_nombre">Nombre del cliente</Label>
              <Input
                id="cliente_nombre"
                name="cliente_nombre"
                placeholder="Nombre o razón social"
                required
              />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="movimiento_comentario_out">Comentarios</Label>
            <Input
              id="movimiento_comentario_out"
              name="movimiento_comentario"
              placeholder="Observaciones de la salida"
            />
          </div>
        </div>
      )}

      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      <Button
        type="submit"
        disabled={pending || total == null || !selectedPosition}
        className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
      >
        {pending ? "Guardando…" : "Registrar movimiento"}
      </Button>
      <MovementConfirmDialog
        open={pendingMovement != null}
        title="Confirmar movimiento"
        lines={pendingMovement?.lines ?? []}
        pending={pending}
        onConfirm={confirmMovement}
        onOpenChange={(open) => {
          if (!open) setPendingMovement(null);
        }}
      />
      {toast
        ? createPortal(
            <div
              role="status"
              aria-live="polite"
              className="fixed right-4 bottom-4 z-[80] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-[#c5ddd9] bg-white p-4 shadow-[0_16px_40px_rgba(11,29,34,0.18)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#0b1d22]">
                    {toast.title}
                  </p>
                  <p className="mt-1 text-sm text-[#3d565b]">{toast.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="text-lg leading-none text-[#5d7479]"
                  aria-label="Cerrar aviso"
                >
                  ×
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </form>
    <ProductEditorDialog
      open={editorOpen}
      product={null}
      onOpenChange={setEditorOpen}
      onSaved={onProductChange}
    />
    </>
  );
}
