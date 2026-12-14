"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  BAG_UNITS,
  BOX_UNITS,
  BUCKET_LITERS,
  CAN_LITERS,
  JERRYCAN_LITERS,
  PRESENTATIONS,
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
import { CategoryPicker } from "@/components/category-picker";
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

export function NewProductDialog({
  open,
  initialName,
  categories,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  initialName: string;
  categories: string[];
  onOpenChange: (open: boolean) => void;
  onCreated: (product: Product) => void;
}) {
  const [name, setName] = useState(initialName);
  const [detail, setDetail] = useState("");
  const [category, setCategory] = useState("");
  const [presentation, setPresentation] = useState<ProductPresentation | "">("");
  const [contentUnit, setContentUnit] = useState<PresentationUnit | "">("");
  const [contentAmount, setContentAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setDetail("");
    setCategory("");
    setPresentation("");
    setContentUnit("");
    setContentAmount("");
    setError(null);
  }, [open, initialName]);

  function choosePresentation(next: ProductPresentation) {
    setPresentation(next);
    setContentAmount("");
    setContentUnit(next === "lata" || next === "balde" || next === "bidon" ? "litros" : "");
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
    if (!category.trim()) {
      setError("Elegí la categoría");
      return;
    }
    if (!presentation) {
      setError("Elegí si viene en caja, bolsa, lata, balde o bidón");
      return;
    }
    let packing: { content_unit: PresentationUnit; content_amount: number };
    try {
      packing = presentationDetails(presentation, contentUnit, contentAmount);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Revisá la presentación");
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
        presentation,
        content_unit: packing.content_unit,
        content_amount: packing.content_amount,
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

  const literOptions =
    presentation === "lata"
      ? CAN_LITERS
      : presentation === "balde"
        ? BUCKET_LITERS
        : presentation === "bidon"
          ? JERRYCAN_LITERS
          : null;
  const literQuestion =
    presentation === "lata"
      ? "Capacidad de la lata"
      : presentation === "balde"
        ? "Capacidad del balde"
        : "Capacidad del bidón";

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
          <CategoryPicker
            id="new-product-category"
            categories={categories}
            value={category}
            onChange={setCategory}
          />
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
          {presentation === "caja" || presentation === "bolsa" ? (
            <div className="space-y-3 rounded-2xl bg-[#f7fbfb] p-3">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  {presentation === "caja"
                    ? "¿Qué se guarda en la caja?"
                    : "¿Cómo se cuenta la bolsa?"}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(presentation === "caja" ? BOX_UNITS : BAG_UNITS).map((item) => (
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
                <div className="space-y-1.5">
                  <Label htmlFor="new-product-content-amount">
                    {amountLabel(presentation, contentUnit)}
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
              ) : null}
            </div>
          ) : null}
          {literOptions ? (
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
