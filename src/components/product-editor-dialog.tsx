"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Product } from "@/lib/types";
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
  brand: string;
  category: string;
  weight_kg: string;
  width_cm: string;
  height_cm: string;
  depth_cm: string;
  expiry_date: string;
  photo_url: string;
  physical_details: string;
};

const emptyDraft: Draft = {
  numeric_code: "",
  code: "",
  description_es: "",
  brand: "",
  category: "",
  weight_kg: "",
  width_cm: "",
  height_cm: "",
  depth_cm: "",
  expiry_date: "",
  photo_url: "",
  physical_details: "",
};

function draftFromProduct(product: Product): Draft {
  return {
    numeric_code: product.numeric_code,
    code: product.code,
    description_es: product.description_es,
    brand: product.brand,
    category: product.category,
    weight_kg: product.weight_kg == null ? "" : String(product.weight_kg),
    width_cm: product.width_cm == null ? "" : String(product.width_cm),
    height_cm: product.height_cm == null ? "" : String(product.height_cm),
    depth_cm: product.depth_cm == null ? "" : String(product.depth_cm),
    expiry_date: product.expiry_date ?? "",
    photo_url: product.photo_url ?? "",
    physical_details: product.physical_details,
  };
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
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(product ? draftFromProduct(product) : emptyDraft);
    setError(null);
  }, [open, product]);

  function setField(name: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const payload = {
      numeric_code: draft.numeric_code.trim(),
      code: draft.code.trim(),
      description_es: draft.description_es.trim(),
      description_en: product?.description_en ?? "",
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
    const res = await fetch(
      editing ? `/api/products/${product.id}` : "/api/products",
      {
        method: editing ? "PATCH" : "POST",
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(90vh,40rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Editar producto" : "Nuevo producto"}
          </DialogTitle>
          <DialogDescription>
            El código numérico tiene 5 dígitos. Nombre, marca y rubro son
            obligatorios. Si dejás el código numérico vacío al crear, se asigna
            el siguiente.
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
            onChange={(value) =>
              setField("numeric_code", value.replace(/\D/g, "").slice(0, 5))
            }
          />
          <Field
            id="editor_code"
            label="Código de catálogo"
            required
            value={draft.code}
            onChange={(value) => setField("code", value)}
          />
          <Field
            id="editor_name"
            label="Nombre"
            required
            value={draft.description_es}
            onChange={(value) => setField("description_es", value)}
          />
          <Field
            id="editor_brand"
            label="Marca"
            required
            value={draft.brand}
            onChange={(value) => setField("brand", value)}
          />
          <Field
            id="editor_category"
            label="Rubro"
            required
            value={draft.category}
            onChange={(value) => setField("category", value)}
          />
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
            <Button
              type="submit"
              disabled={pending}
              className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
            >
              {pending ? "Guardando…" : editing ? "Guardar cambios" : "Crear producto"}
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
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  inputMode?: "numeric";
  maxLength?: number;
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
        inputMode={inputMode}
        maxLength={maxLength}
        step={type === "number" ? "0.01" : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
