"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PRODUCT_CATEGORIES, isProductCategory } from "@/lib/categories";
import type { PresentationUnit, Product, ProductPresentation } from "@/lib/types";
import {
  DEFAULT_ELECTRODE_LENGTH_CM,
  ELECTRODE_DIAMETERS,
  formatElectrodeDiameter,
  isElectrodeText,
  parseElectrodeFromDescription,
} from "@/lib/electrodes";
import {
  BAG_UNITS,
  BOX_UNITS,
  CAN_LITERS,
  CONTAINER_UNITS,
  PRESENTATIONS,
  TAMBOR_LITERS,
  isProductSketch,
  presentationDetails,
} from "@/lib/presentation";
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

type Draft = {
  numeric_code: string;
  code: string;
  description_es: string;
  detail: string;
  brand: string;
  category: string;
  weight_kg: string;
  width_cm: string;
  height_cm: string;
  depth_cm: string;
  expiry_date: string;
  photo_url: string;
  physical_details: string;
  electrode_diameter: string;
  electrode_type: string;
  electrode_length_cm: string;
};

const emptyDraft: Draft = {
  numeric_code: "",
  code: "",
  description_es: "",
  detail: "",
  brand: "",
  category: "",
  weight_kg: "",
  width_cm: "",
  height_cm: "",
  depth_cm: "",
  expiry_date: "",
  photo_url: "",
  physical_details: "",
  electrode_diameter: "",
  electrode_type: "",
  electrode_length_cm: String(DEFAULT_ELECTRODE_LENGTH_CM),
};

function draftFromProduct(product: Product): Draft {
  return {
    numeric_code: product.numeric_code,
    code: product.code,
    description_es: product.description_es,
    detail: product.detail,
    brand: product.brand,
    category: product.category,
    weight_kg: product.weight_kg == null ? "" : String(product.weight_kg),
    width_cm: product.width_cm == null ? "" : String(product.width_cm),
    height_cm: product.height_cm == null ? "" : String(product.height_cm),
    depth_cm: product.depth_cm == null ? "" : String(product.depth_cm),
    expiry_date: product.expiry_date ?? "",
    photo_url: product.photo_url ?? "",
    physical_details: product.physical_details,
    electrode_diameter:
      product.electrode_diameter == null
        ? ""
        : formatElectrodeDiameter(product.electrode_diameter),
    electrode_type: product.electrode_type,
    electrode_length_cm:
      product.electrode_length_cm == null
        ? String(DEFAULT_ELECTRODE_LENGTH_CM)
        : String(product.electrode_length_cm),
  };
}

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

export function ProductEditorDialog({
  open,
  product,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  product: Product | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (product: Product) => void;
}) {
  const editing = product != null;
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [presentation, setPresentation] = useState<ProductPresentation | "">("");
  const [contentUnit, setContentUnit] = useState<PresentationUnit | "">("");
  const [contentAmount, setContentAmount] = useState("");
  const [addingPresentation, setAddingPresentation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const electrode = isElectrodeText(draft.category, draft.description_es);
  const completingSketch =
    editing && product != null && isProductSketch(product) && !addingPresentation;

  useEffect(() => {
    if (!open) return;
    const next = product ? draftFromProduct(product) : emptyDraft;
    if (product && isElectrodeText(product.category, product.description_es)) {
      const parsed = parseElectrodeFromDescription(product.description_es);
      if (!next.electrode_diameter && parsed.diameter != null) {
        next.electrode_diameter = formatElectrodeDiameter(parsed.diameter);
      }
      if (!next.electrode_type && parsed.type) next.electrode_type = parsed.type;
    }
    setDraft(next);
    setPresentation(
      product && isElectrodeText(product.category, product.description_es)
        ? "caja"
        : (product?.presentation ?? ""),
    );
    setContentUnit(
      product && isElectrodeText(product.category, product.description_es)
        ? "kg"
        : (product?.content_unit ?? ""),
    );
    setContentAmount(
      product?.content_amount == null ? "" : String(product.content_amount),
    );
    setAddingPresentation(false);
    setError(null);
  }, [open, product]);

  function setField(name: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function choosePresentation(next: ProductPresentation) {
    setPresentation(next);
    setContentAmount(next === "tambor" ? String(TAMBOR_LITERS) : "");
    setContentUnit(next === "lata" || next === "tambor" ? "litros" : "");
    setError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedPresentation = electrode ? "caja" : presentation;
    const selectedUnit = electrode ? "kg" : contentUnit;
    if (electrode && !draft.electrode_diameter) {
      setError("Elegí el diámetro: 2.0, 2.5, 3.25 o 4.00");
      return;
    }
    if (electrode && !draft.electrode_type.trim()) {
      setError("Ingresá el tipo de electrodo, por ejemplo 6013");
      return;
    }
    if (!selectedPresentation) {
      setError("Elegí el envase del producto");
      return;
    }
    if (
      !completingSketch &&
      draft.category !== (product?.category ?? "") &&
      !isProductCategory(draft.category)
    ) {
      setError("Elegí la categoría");
      return;
    }
    if (!editing && !isProductCategory(draft.category)) {
      setError("Elegí la categoría");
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
      setError(caught instanceof Error ? caught.message : "Revisá el envase");
      return;
    }
    setPending(true);
    setError(null);
    const payload = {
      numeric_code: draft.numeric_code.trim(),
      code: draft.code.trim(),
      description_es: draft.description_es.trim(),
      description_en: product?.description_en ?? draft.description_es.trim(),
      detail: draft.detail.trim(),
      presentation: selectedPresentation,
      content_unit: packing.content_unit,
      content_amount: packing.content_amount,
      electrode_diameter: electrode ? draft.electrode_diameter : "",
      electrode_type: electrode ? draft.electrode_type : "",
      electrode_length_cm: electrode ? draft.electrode_length_cm : "",
      brand: draft.brand.trim(),
      category: draft.category.trim(),
      weight_kg: draft.weight_kg,
      width_cm: draft.width_cm,
      height_cm: draft.height_cm,
      depth_cm: draft.depth_cm,
      stock: 0,
      expiry_date: draft.expiry_date,
      photo_url: draft.photo_url.trim(),
      physical_details: draft.physical_details.trim(),
    };
    const creating = !editing || addingPresentation;
    const res = await fetch(
      creating ? "/api/products" : `/api/products/${product.id}`,
      {
        method: creating ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setError(data.error || "No se pudo guardar el producto");
      return;
    }
    onSaved(data as Product);
    onOpenChange(false);
  }

  const literOptions = presentation === "lata" ? CAN_LITERS : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(90vh,44rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {addingPresentation
              ? "Nueva presentación"
              : completingSketch
                ? "Completar envase"
                : editing
                  ? "Editar producto"
                  : "Nuevo producto"}
          </DialogTitle>
          <DialogDescription>
            {completingSketch
              ? "El código, la descripción y el resto de datos ya están cargados. Completá el envase y la presentación."
              : electrode
                ? "El electrodo se guarda por diámetro, tipo, longitud y kilos por caja. El mismo código puede tener otra caja con otros kilos."
                : "El código numérico tiene 5 dígitos. La descripción, el envase y la presentación son obligatorios."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
          <Field
            id="editor_numeric_code"
            label="Código"
            required={editing}
            value={draft.numeric_code}
            inputMode="numeric"
            maxLength={5}
            readOnly={completingSketch}
            onChange={(value) =>
              setField("numeric_code", value.replace(/\D/g, "").slice(0, 5))
            }
          />
          <Field
            id="editor_code"
            label="Código de catálogo"
            required
            value={draft.code}
            readOnly={completingSketch}
            onChange={(value) => setField("code", value)}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="editor_name">Descripción *</Label>
            <Input
              id="editor_name"
              value={draft.description_es}
              required
              readOnly={completingSketch}
              onChange={(event) => setField("description_es", event.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="editor_detail">Detalle</Label>
            <Input
              id="editor_detail"
              value={draft.detail}
              readOnly={completingSketch}
              onChange={(event) => setField("detail", event.target.value)}
            />
          </div>
          <Field
            id="editor_brand"
            label="Marca"
            value={draft.brand}
            readOnly={completingSketch}
            onChange={(value) => setField("brand", value)}
          />
          {completingSketch ? (
            <Field
              id="editor_category"
              label="Rubro"
              required
              value={draft.category}
              readOnly
              onChange={(value) => setField("category", value)}
            />
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="editor_category">Categoría *</Label>
              <select
                id="editor_category"
                value={draft.category}
                required
                onChange={(event) => setField("category", event.target.value)}
                className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
              >
                <option value="">Elegí la categoría</option>
                {draft.category && !isProductCategory(draft.category) ? (
                  <option value={draft.category}>{draft.category}</option>
                ) : null}
                {PRODUCT_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          )}
          {electrode ? (
            <div className="grid gap-3 rounded-2xl bg-[#f7fbfb] p-3 sm:col-span-2 sm:grid-cols-3">
              <fieldset className="space-y-2 sm:col-span-3">
                <legend className="text-sm font-medium">Diámetro *</legend>
                <div className="flex flex-wrap gap-2">
                  {ELECTRODE_DIAMETERS.map((diameter) => {
                    const label = formatElectrodeDiameter(diameter);
                    return (
                      <Choice
                        key={label}
                        name="editor-electrode-diameter"
                        checked={draft.electrode_diameter === label}
                        label={label}
                        onSelect={() => setField("electrode_diameter", label)}
                      />
                    );
                  })}
                </div>
              </fieldset>
              <Field
                id="editor_electrode_type"
                label="Tipo"
                required
                value={draft.electrode_type}
                onChange={(value) => setField("electrode_type", value)}
              />
              <Field
                id="editor_electrode_length"
                label="Longitud (cm)"
                type="number"
                value={draft.electrode_length_cm}
                onChange={(value) => setField("electrode_length_cm", value)}
              />
              <Field
                id="editor_electrode_kg"
                label="Kilos por caja"
                required
                value={contentAmount}
                onChange={setContentAmount}
              />
            </div>
          ) : null}
          {electrode ? null : (
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium">Envase *</legend>
            <div className="flex flex-wrap gap-2">
              {PRESENTATIONS.map((item) => (
                <Choice
                  key={item.id}
                  name="editor-presentation"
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
            <div className="space-y-3 rounded-2xl bg-[#f7fbfb] p-3 sm:col-span-2">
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
                      name="editor-content-unit"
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
                <div className="space-y-1.5">
                  <Label htmlFor="editor_content_amount">
                    {presentation === "balde" || presentation === "bidon"
                      ? contentUnit === "kg"
                        ? `Kg por ${presentation === "balde" ? "balde" : "bidón"}`
                        : `Litros por ${presentation === "balde" ? "balde" : "bidón"}`
                      : amountLabel(presentation, contentUnit)}
                  </Label>
                  <Input
                    id="editor_content_amount"
                    inputMode="decimal"
                    value={contentAmount}
                    onChange={(event) => setContentAmount(event.target.value)}
                    placeholder="Ej. 12,5"
                    required
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {!electrode && presentation === "tambor" ? (
            <p className="rounded-2xl bg-[#f7fbfb] p-3 text-sm text-[#0b1d22] sm:col-span-2">
              Cada tambor trae 200 litros.
            </p>
          ) : null}
          {!electrode && literOptions ? (
            <fieldset className="space-y-2 rounded-2xl bg-[#f7fbfb] p-3 sm:col-span-2">
              <legend className="text-sm font-medium">Capacidad de la lata</legend>
              <div className="flex flex-wrap gap-2">
                {literOptions.map((liters) => (
                  <Choice
                    key={liters}
                    name="editor-content-amount"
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
          <Field
            id="editor_weight"
            label="Peso (kg)"
            type="number"
            value={draft.weight_kg}
            onChange={(value) => setField("weight_kg", value)}
          />
          <Field
            id="editor_expiry"
            label="Vencimiento"
            type="date"
            value={draft.expiry_date}
            onChange={(value) => setField("expiry_date", value)}
          />
          <Field
            id="editor_width"
            label="Ancho (cm)"
            type="number"
            value={draft.width_cm}
            onChange={(value) => setField("width_cm", value)}
          />
          <Field
            id="editor_height"
            label="Alto (cm)"
            type="number"
            value={draft.height_cm}
            onChange={(value) => setField("height_cm", value)}
          />
          <Field
            id="editor_depth"
            label="Profundidad (cm)"
            type="number"
            value={draft.depth_cm}
            onChange={(value) => setField("depth_cm", value)}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="editor_photo">Imagen</Label>
            <Input
              id="editor_photo"
              value={draft.photo_url}
              placeholder="Enlace de la imagen, si ya lo tenés"
              onChange={(event) => setField("photo_url", event.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="editor_graphic">Descripción gráfica</Label>
            <textarea
              id="editor_graphic"
              value={draft.physical_details}
              placeholder="Cómo se ve el producto, el embalaje o una referencia visual"
              onChange={(event) =>
                setField("physical_details", event.target.value)
              }
              className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
          {error ? (
            <p className="text-sm text-[#c45c26] sm:col-span-2">{error}</p>
          ) : null}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            {editing && !addingPresentation && !completingSketch ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddingPresentation(true);
                  setContentAmount("");
                  setError(null);
                }}
              >
                Agregar otra presentación
              </Button>
            ) : null}
            <Button
              type="submit"
              disabled={pending}
              className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
            >
              {pending
                ? "Guardando…"
                : addingPresentation
                  ? "Guardar presentación"
                  : completingSketch
                    ? "Guardar envase"
                    : editing
                      ? "Guardar cambios"
                      : "Crear producto"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  required = false,
  type = "text",
  inputMode,
  maxLength,
  readOnly = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  inputMode?: "numeric";
  maxLength?: number;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        required={required}
        readOnly={readOnly}
        inputMode={inputMode}
        maxLength={maxLength}
        step={type === "number" ? "0.01" : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
