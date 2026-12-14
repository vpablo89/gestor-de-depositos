"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SessionUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProductCreateForm({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (user.readOnly) return null;

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(formData.entries())),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo crear el producto");
        return;
      }
      router.refresh();
    });
  }

  return (
    <form
      action={onSubmit}
      className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
    >
      <h3 className="font-heading text-xl text-[#0b1d22]">Nuevo producto</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["numeric_code", "Código", "00009"],
          ["code", "Código de catálogo", "ALM-010"],
          ["description_es", "Descripción (ES)", "Nombre en español"],
          ["description_en", "Description (EN)", "English name"],
          ["brand", "Marca", "Marca"],
          ["category", "Categoría", "Categoría"],
          ["photo_url", "URL de foto", "https://..."],
        ].map(([name, label, placeholder]) => (
          <div key={name} className="space-y-1.5">
            <Label htmlFor={name}>{label}</Label>
            <Input
              id={name}
              name={name}
              placeholder={placeholder}
              required={name === "code" || name.startsWith("description")}
              inputMode={name === "numeric_code" ? "numeric" : undefined}
              maxLength={name === "numeric_code" ? 5 : undefined}
              pattern={name === "numeric_code" ? "\\d{1,5}" : undefined}
            />
          </div>
        ))}
        <div className="space-y-1.5">
          <Label htmlFor="stock">Stock inicial</Label>
          <Input
            id="stock"
            name="stock"
            type="number"
            min={0}
            step={1}
            defaultValue={0}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="weight_kg">Peso (kg)</Label>
          <Input id="weight_kg" name="weight_kg" type="number" step="0.01" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="width_cm">Ancho (cm)</Label>
          <Input id="width_cm" name="width_cm" type="number" step="0.1" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="height_cm">Alto (cm)</Label>
          <Input id="height_cm" name="height_cm" type="number" step="0.1" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="depth_cm">Profundidad (cm)</Label>
          <Input id="depth_cm" name="depth_cm" type="number" step="0.1" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="expiry_date">Vencimiento</Label>
          <Input id="expiry_date" name="expiry_date" type="date" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="physical_details">Detalles físicos</Label>
          <Input
            id="physical_details"
            name="physical_details"
            placeholder="Embalaje, fragilidad, apilado…"
          />
        </div>
      </div>
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
      >
        {pending ? "Creando…" : "Agregar producto"}
      </Button>
    </form>
  );
}
