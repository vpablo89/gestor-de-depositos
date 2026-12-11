"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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

  if (user.readOnly) {
    return (
      <div className="rounded-3xl border border-[#d7e4e7] bg-[#f7fbfc] p-5 text-sm text-[#5d7479]">
        Modo solo lectura: no se pueden registrar entradas ni salidas.
      </div>
    );
  }

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      setError(null);
      setOk(null);
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          movement_type: formData.get("movement_type"),
          product_id: formData.get("product_id"),
          quantity: Number(formData.get("quantity")),
          person_name: formData.get("person_name"),
          location_label: formData.get("location_label"),
          notes: formData.get("notes"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el movimiento");
        return;
      }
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
            defaultValue={products[0]?.id}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.description_es}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quantity">Cantidad</Label>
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
    </form>
  );
}
