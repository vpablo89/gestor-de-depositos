"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/types";
import {
  catalogProductKey,
  enteredQuantityToStock,
  formatStock,
  groupCatalogProducts,
  kgPerBox,
  productChoiceLabel,
} from "@/lib/presentation";
import type { SessionUser } from "@/lib/auth";
import {
  MovementConfirmDialog,
  type MovementDetailLine,
} from "@/components/movement-confirm-dialog";
import { PackingOptionPicker } from "@/components/packing-option-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type MovementDraft = {
  movement_type: string;
  product_id: string;
  quantity: number;
  person_name: string;
  location_label: string;
  notes: string;
  lines: MovementDetailLine[];
};

export function MovementForm({
  products,
  user,
}: {
  products: Product[];
  user: SessionUser;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [draft, setDraft] = useState<MovementDraft | null>(null);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((item) => item.id === productId) ?? null;
  const packingVariants = useMemo(() => {
    if (!product) return [];
    const key = catalogProductKey(product);
    return (
      groupCatalogProducts(
        products.filter((item) => catalogProductKey(item) === key),
      )[0] ?? [product]
    );
  }, [product, products]);

  if (user.readOnly) {
    return (
      <div className="rounded-3xl border border-[#d7e4e7] bg-[#f7fbfc] p-5 text-sm text-[#5d7479]">
        Modo solo lectura: no se pueden registrar entradas ni salidas.
      </div>
    );
  }

  function onSubmit(formData: FormData) {
    const movementType = String(formData.get("movement_type") ?? "");
    const productId = String(formData.get("product_id") ?? "");
    const quantity = Number(formData.get("quantity"));
    const personName = String(formData.get("person_name") ?? "").trim();
    const locationLabel = String(formData.get("location_label") ?? "").trim();
    const notes = String(formData.get("notes") ?? "").trim();
    const product = products.find((item) => item.id === productId);
    if (!product) {
      setError("Elegí un producto");
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError(
        kgPerBox(product) != null
          ? "La cantidad de cajas tiene que ser un entero mayor a 0"
          : "La cantidad tiene que ser un entero mayor a 0",
      );
      return;
    }
    const stockQuantity = enteredQuantityToStock(product, quantity);
    if (!Number.isInteger(stockQuantity) || stockQuantity < 1) {
      setError("El total tiene que ser un número entero");
      return;
    }
    if (!personName) {
      setError("Indicá la persona a cargo");
      return;
    }
    const lines: MovementDetailLine[] = [
      {
        label: "Tipo",
        value: movementType === "salida" ? "Salida" : "Entrada",
      },
      {
        label: "Producto",
        value: productChoiceLabel(product),
      },
      { label: "Cantidad", value: formatStock(product, stockQuantity) },
      { label: "Persona", value: personName },
    ];
    if (locationLabel) lines.push({ label: "Ubicación", value: locationLabel });
    if (notes) lines.push({ label: "Notas", value: notes });
    setError(null);
    setOk(null);
    setDraft({
      movement_type: movementType,
      product_id: productId,
      quantity: stockQuantity,
      person_name: personName,
      location_label: locationLabel,
      notes,
      lines,
    });
  }

  function confirmMovement() {
    if (!draft) return;
    startTransition(async () => {
      setError(null);
      setOk(null);
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          movement_type: draft.movement_type,
          product_id: draft.product_id,
          quantity: draft.quantity,
          person_name: draft.person_name,
          location_label: draft.location_label,
          notes: draft.notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDraft(null);
        setError(data.error || "No se pudo registrar el movimiento");
        return;
      }
      setDraft(null);
      setOk("Movimiento registrado correctamente");
      router.refresh();
    });
  }

  return (
    <form
      action={onSubmit}
      className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
    >
      <h3 className="font-heading text-xl text-[#0b1d22]">
        Registrar entrada / salida
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="movement_type">Tipo</Label>
          <select
            id="movement_type"
            name="movement_type"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            defaultValue="entrada"
          >
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="product_id">Producto</Label>
          <select
            id="product_id"
            name="product_id"
            required
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {productChoiceLabel(p)}
              </option>
            ))}
          </select>
          {product ? (
            <div className="pt-2">
              <PackingOptionPicker
                name="movement-form-packing"
                variants={packingVariants}
                selectedId={product.id}
                onSelect={(next) => setProductId(next.id)}
              />
            </div>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quantity">Cantidad</Label>
          <p className="text-xs text-[#5d7479]">
            Si el producto viene en cajas por kg, ingresá la cantidad de cajas.
          </p>
          <Input
            id="quantity"
            name="quantity"
            type="number"
            min={1}
            defaultValue={1}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="person_name">Persona a cargo</Label>
          <Input
            id="person_name"
            name="person_name"
            defaultValue={user.name}
            required
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="location_label">Ubicación</Label>
          <Input
            id="location_label"
            name="location_label"
            placeholder="Ej: Rack Este P3 N2"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="notes">Notas</Label>
          <Input id="notes" name="notes" placeholder="Observaciones" />
        </div>
      </div>
      {error ? (
        <p className="text-sm text-[#c45c26]">{error}</p>
      ) : null}
      {ok ? <p className="text-sm text-[#1f6f78]">{ok}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
      >
        {pending ? "Guardando…" : "Registrar movimiento"}
      </Button>
      <MovementConfirmDialog
        open={draft != null}
        title="Confirmar movimiento"
        lines={draft?.lines ?? []}
        pending={pending}
        onConfirm={confirmMovement}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
      />
    </form>
  );
}
