"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Shelf } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { canManageShelves } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

type ShelfWithItems = Shelf & {
  items: Array<{
    id: string;
    level: number;
    quantity: number;
    product: {
      code: string;
      description_es: string;
      photo_url: string | null;
    };
  }>;
};

export function ShelfEditor({
  shelves,
  user,
}: {
  shelves: ShelfWithItems[];
  user: SessionUser;
}) {
  const canEdit = canManageShelves(user.role);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {shelves.map((shelf) => (
        <ShelfCard key={shelf.id} shelf={shelf} canEdit={canEdit} />
      ))}
    </div>
  );
}

function ShelfCard({
  shelf,
  canEdit,
}: {
  shelf: ShelfWithItems;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isAerial = shelf.kind === "aerial";

  function save(formData: FormData) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/shelves", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: shelf.id,
          name: formData.get("name"),
          width_cm: Number(formData.get("width_cm")),
          height_cm: formData.get("height_cm") || null,
          length_cm: formData.get("length_cm") || null,
          levels: Number(formData.get("levels")),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo guardar");
        return;
      }
      router.refresh();
    });
  }

  return (
    <article className="overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white shadow-[0_12px_40px_rgba(11,29,34,0.06)]">
      <div
        className={[
          "px-5 py-4 text-white",
          isAerial
            ? "bg-gradient-to-r from-[#0b1d22] to-[#1f6f78]"
            : "bg-gradient-to-r from-[#1f6f78] to-[#2f8f7b]",
        ].join(" ")}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-heading text-xl">{shelf.name}</h3>
          <Badge className="bg-white/15 text-white">
            {isAerial ? "Aérea" : "Estándar"}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-white/75">
          {isAerial
            ? `${shelf.length_cm ?? "—"} × ${shelf.width_cm} cm`
            : `${shelf.width_cm} cm · alto ${shelf.height_cm ?? "—"} cm · ${shelf.levels} niveles`}
        </p>
      </div>

      <div className="space-y-4 p-5">
        <div className="space-y-2">
          {Array.from({ length: shelf.levels }, (_, i) => {
            const level = i + 1;
            const items = shelf.items.filter((item) => item.level === level);
            return (
              <div
                key={level}
                className="rounded-2xl border border-[#e7eff1] bg-[#f7fbfc] p-3"
              >
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#5d7479]">
                  Nivel {level}
                </p>
                {items.length === 0 ? (
                  <p className="text-sm text-[#7a9095]">Vacío</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li key={item.id} className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            item.product.photo_url ?? "/placeholder-product.svg"
                          }
                          alt=""
                          className="h-10 w-10 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#0b1d22]">
                            {item.product.description_es}
                          </p>
                          <p className="text-xs text-[#5d7479]">
                            {item.product.code} · qty {item.quantity}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {canEdit ? (
          <form action={save} className="grid gap-3 border-t border-[#e7eff1] pt-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={`name-${shelf.id}`}>Nombre</Label>
              <Input
                id={`name-${shelf.id}`}
                name="name"
                defaultValue={shelf.name}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`width-${shelf.id}`}>Ancho (cm)</Label>
              <Input
                id={`width-${shelf.id}`}
                name="width_cm"
                type="number"
                step="0.1"
                defaultValue={shelf.width_cm}
                required
              />
            </div>
            {isAerial ? (
              <div className="space-y-1.5">
                <Label htmlFor={`length-${shelf.id}`}>Largo (cm)</Label>
                <Input
                  id={`length-${shelf.id}`}
                  name="length_cm"
                  type="number"
                  step="0.1"
                  defaultValue={shelf.length_cm ?? ""}
                />
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor={`height-${shelf.id}`}>Alto (cm)</Label>
                  <Input
                    id={`height-${shelf.id}`}
                    name="height_cm"
                    type="number"
                    step="0.1"
                    defaultValue={shelf.height_cm ?? ""}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`levels-${shelf.id}`}>Cantidad de niveles</Label>
                  <Input
                    id={`levels-${shelf.id}`}
                    name="levels"
                    type="number"
                    min={1}
                    defaultValue={shelf.levels}
                    required
                  />
                </div>
              </>
            )}
            {isAerial ? (
              <input type="hidden" name="levels" value={shelf.levels} />
            ) : (
              <input type="hidden" name="length_cm" value="" />
            )}
            {error ? (
              <p className="text-sm text-[#c45c26] sm:col-span-2">{error}</p>
            ) : null}
            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={pending}
                className="bg-[#0b1d22] text-white hover:bg-[#16333a]"
              >
                {pending ? "Guardando…" : "Guardar medidas"}
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-[#5d7479]">
            Solo administrador, propietario o responsable pueden personalizar
            medidas.
          </p>
        )}
      </div>
    </article>
  );
}
