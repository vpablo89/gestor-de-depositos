"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_ELECTRODE_LENGTH_CM,
  ELECTRODE_DIAMETERS,
  formatElectrodeDiameter,
  isElectrodeText,
} from "@/lib/electrodes";
import { PRODUCT_CATEGORIES, isProductCategory } from "@/lib/categories";
import {
  BAG_UNITS,
  BOX_UNITS,
  CAN_LITERS,
  CONTAINER_UNITS,
  PRESENTATIONS,
  TAMBOR_LITERS,
  parsePositiveAmount,
  parsePositiveInteger,
  presentationDetails,
} from "@/lib/presentation";
import type { PresentationUnit, Product, ProductPresentation } from "@/lib/types";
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

function amountLabel(
  presentation: ProductPresentation,
  unit: PresentationUnit | "",
): string {
  if (presentation === "bolsa" && unit === "kg") return "Kilos por bolsa";
  if (presentation === "bolsa") return "Unidades por bolsa";
  if (unit === "kg") return "Kilos por caja";
  if (unit === "litros") return "Litros por caja";
  return "Unidades por caja";
}

function formatTotal(value: number): string {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(
    value,
  );
}

function boxTotalLabel(
  boxes: string,
  amount: string,
  unit: PresentationUnit | "",
): string | null {
  const boxCount = parsePositiveInteger(boxes);
  const perBox = parsePositiveAmount(amount);
  if (boxCount == null || perBox == null) return null;
  const total = boxCount * perBox;
  if (unit === "kg") return `${formatTotal(total)} kg en total`;
  if (unit === "litros") {
    return `${formatTotal(total)} ${total === 1 ? "litro" : "litros"} en total`;
  }
  return `${formatTotal(total)} ${total === 1 ? "unidad" : "unidades"} en total`;
}

export function NewProductDialog({
  open,
  initialName,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  initialName: string;
  onOpenChange: (open: boolean) => void;
  onCreated: (product: Product) => void;
}) {
  const [name, setName] = useState(initialName);
  const [detail, setDetail] = useState("");
  const [category, setCategory] = useState("");
  const [presentation, setPresentation] = useState<ProductPresentation | "">("");
  const [contentUnit, setContentUnit] = useState<PresentationUnit | "">("");
  const [contentAmount, setContentAmount] = useState("");
  const [boxCount, setBoxCount] = useState("");
  const [electrodeDiameter, setElectrodeDiameter] = useState("");
  const [electrodeType, setElectrodeType] = useState("");
  const [electrodeLength, setElectrodeLength] = useState(
    String(DEFAULT_ELECTRODE_LENGTH_CM),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const electrode = isElectrodeText(name, category);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setDetail("");
    setCategory("");
    setPresentation("");
    setContentUnit("");
    setContentAmount("");
    setBoxCount("");
    setElectrodeDiameter("");
    setElectrodeType("");
    setElectrodeLength(String(DEFAULT_ELECTRODE_LENGTH_CM));
    setError(null);
  }, [open, initialName]);

  function choosePresentation(next: ProductPresentation) {
    setPresentation(next);
    setContentAmount("");
    setBoxCount("");
    setContentUnit(
      next === "lata" || next === "tambor"
        ? "litros"
        : "",
    );
    if (next === "tambor") setContentAmount(String(TAMBOR_LITERS));
    setError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Ingresá el nombre");
      return;
    }
    if (!detail.trim()) {
      setError("Ingresá la descripción");
      return;
    }
    if (!isProductCategory(category)) {
      setError("Elegí la categoría");
      return;
    }
    const selectedPresentation = electrode ? "caja" : presentation;
    const selectedUnit = electrode ? "kg" : contentUnit;
    if (!selectedPresentation) {
      setError("Elegí si viene en caja, bolsa, lata, balde, bidón o tambor");
      return;
    }
    let packing: { content_unit: PresentationUnit; content_amount: number };
    try {
      packing = presentationDetails(
        selectedPresentation,
        selectedUnit,
        contentAmount,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Revisá la presentación");
      return;
    }
    if (selectedPresentation === "caja" && parsePositiveInteger(boxCount) == null) {
      setError("Indicá cuántas cajas hay");
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch("/api/products", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        quick: true,
        description_es: name.trim(),
        description_en: name.trim(),
        detail: detail.trim(),
        category: category.trim(),
        presentation: selectedPresentation,
        content_unit: packing.content_unit,
        content_amount: packing.content_amount,
        electrode_diameter: electrode ? electrodeDiameter : "",
        electrode_type: electrode ? electrodeType : "",
        electrode_length_cm: electrode ? electrodeLength : "",
        brand: "",
        stock: 0,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as Product & {
      error?: string;
    };
    setPending(false);
    if (!response.ok) {
      setError(body.error ?? "No se pudo registrar el producto");
      return;
    }
    onCreated(body);
    onOpenChange(false);
  }

  const literOptions = presentation === "lata" ? CAN_LITERS : null;
  const literQuestion = "Capacidad de la lata";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Agregar producto</DialogTitle>
          <DialogDescription>
            Nombre, descripción, categoría y presentación son obligatorios.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="new-product-name">Nombre</Label>
            <Input
              id="new-product-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-product-detail">Descripción</Label>
            <Input
              id="new-product-detail"
              value={detail}
              onChange={(event) => setDetail(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-product-category">Categoría</Label>
            <select
              id="new-product-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              required
              className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
            >
              <option value="">Elegí la categoría</option>
              {PRODUCT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          {electrode ? (
            <div className="space-y-3 rounded-2xl bg-[#f7fbfb] p-3">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Diámetro</legend>
                <div className="flex flex-wrap gap-2">
                  {ELECTRODE_DIAMETERS.map((diameter) => {
                    const label = formatElectrodeDiameter(diameter);
                    return (
                      <Choice
                        key={label}
                        name="new-product-electrode-diameter"
                        checked={electrodeDiameter === label}
                        label={label}
                        onSelect={() => setElectrodeDiameter(label)}
                      />
                    );
                  })}
                </div>
              </fieldset>
              <div className="space-y-1.5">
                <Label htmlFor="new-product-electrode-type">Tipo</Label>
                <Input
                  id="new-product-electrode-type"
                  value={electrodeType}
                  onChange={(event) => setElectrodeType(event.target.value)}
                  placeholder="6013"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-product-electrode-length">Longitud (cm)</Label>
                <Input
                  id="new-product-electrode-length"
                  inputMode="decimal"
                  value={electrodeLength}
                  onChange={(event) => setElectrodeLength(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-product-electrode-kg">Kilos por caja</Label>
                <Input
                  id="new-product-electrode-kg"
                  inputMode="decimal"
                  value={contentAmount}
                  onChange={(event) => setContentAmount(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-product-electrode-boxes">Cantidad de cajas</Label>
                <Input
                  id="new-product-electrode-boxes"
                  inputMode="numeric"
                  value={boxCount}
                  onChange={(event) => setBoxCount(event.target.value)}
                  required
                />
              </div>
              {boxTotalLabel(boxCount, contentAmount, "kg") ? (
                <p className="text-sm font-medium text-[#0b1d22]">
                  {boxTotalLabel(boxCount, contentAmount, "kg")}
                </p>
              ) : null}
            </div>
          ) : null}
          {electrode ? null : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Presentación</legend>
            <div className="flex flex-wrap gap-2">
              {PRESENTATIONS.map((item) => (
                <Choice
                  key={item.id}
                  name="new-product-presentation"
                  checked={presentation === item.id}
                  label={item.label}
                  onSelect={() => choosePresentation(item.id)}
                />
              ))}
            </div>
          </fieldset>
          )}
          {!electrode &&
          (presentation === "caja" ||
            presentation === "bolsa" ||
            presentation === "balde" ||
            presentation === "bidon") ? (
            <div className="space-y-3 rounded-2xl bg-[#f7fbfb] p-3">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  {presentation === "caja"
                    ? "¿Qué se guarda en la caja?"
                    : presentation === "bolsa"
                      ? "¿Cómo se cuenta la bolsa?"
                      : presentation === "balde"
                        ? "¿El balde viene medido en litros o en kg?"
                        : "¿El bidón viene medido en litros o en kg?"}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(presentation === "caja"
                    ? BOX_UNITS
                    : presentation === "bolsa"
                      ? BAG_UNITS
                      : CONTAINER_UNITS
                  ).map((item) => (
                    <Choice
                      key={item.id}
                      name="new-product-content-unit"
                      checked={contentUnit === item.id}
                      label={item.label}
                      onSelect={() => {
                        setContentUnit(item.id);
                        setError(null);
                      }}
                    />
                  ))}
                </div>
              </fieldset>
              {contentUnit ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-product-content-amount">
                      {presentation === "balde" || presentation === "bidon"
                        ? contentUnit === "kg"
                          ? `Kg por ${presentation === "balde" ? "balde" : "bidón"}`
                          : `Litros por ${presentation === "balde" ? "balde" : "bidón"}`
                        : amountLabel(presentation, contentUnit)}
                    </Label>
                    <Input
                      id="new-product-content-amount"
                      inputMode="decimal"
                      value={contentAmount}
                      onChange={(event) => setContentAmount(event.target.value)}
                      placeholder="Ej. 12,5"
                      required
                    />
                    <p className="text-xs text-[#5d7479]">
                      Se pueden ingresar números con decimales.
                    </p>
                  </div>
                  {presentation === "caja" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="new-product-boxes">Cantidad de cajas</Label>
                      <Input
                        id="new-product-boxes"
                        inputMode="numeric"
                        value={boxCount}
                        onChange={(event) => setBoxCount(event.target.value)}
                        placeholder="Ej. 2"
                        required
                      />
                      {boxTotalLabel(boxCount, contentAmount, contentUnit) ? (
                        <p className="text-sm font-medium text-[#0b1d22]">
                          {boxTotalLabel(boxCount, contentAmount, contentUnit)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {!electrode && presentation === "tambor" ? (
            <p className="rounded-2xl bg-[#f7fbfb] p-3 text-sm text-[#0b1d22]">
              Cada tambor trae 200 litros.
            </p>
          ) : null}
          {!electrode && literOptions ? (
            <fieldset className="space-y-2 rounded-2xl bg-[#f7fbfb] p-3">
              <legend className="text-sm font-medium">{literQuestion}</legend>
              <div className="flex flex-wrap gap-2">
                {literOptions.map((liters) => (
                  <Choice
                    key={liters}
                    name="new-product-content-amount"
                    checked={contentAmount === String(liters)}
                    label={`${liters} ${liters === 1 ? "litro" : "litros"}`}
                    onSelect={() => {
                      setContentAmount(String(liters));
                      setContentUnit("litros");
                      setError(null);
                    }}
                  />
                ))}
              </div>
            </fieldset>
          ) : null}
          {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar producto"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
