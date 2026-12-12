"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product, WarehousePosition } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function matchesProduct(product: Product, query: string) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return false;
  return [product.code, product.description_es, product.brand, product.category]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function placeName(position: WarehousePosition) {
  const stock =
    position.quantity > 0 ? ` · ${position.quantity} u.` : "";
  return `${position.group} · ${position.label}${stock}`;
}

export function RegisterOperationForm({
  products,
  user,
  onStockChange,
}: {
  products: Product[];
  user: SessionUser;
  onStockChange?: (productId: string, nextStock: number) => void;
}) {
  const [kind, setKind] = useState<"ingreso" | "interno">("ingreso");
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [positions, setPositions] = useState<WarehousePosition[]>([]);
  const [quantity, setQuantity] = useState("1");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [newPallet, setNewPallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const matches = useMemo(() => {
    if (query.trim().length < 2) return [];
    return products.filter((product) => matchesProduct(product, query)).slice(0, 8);
  }, [products, query]);
  const product = products.find((item) => item.id === productId) ?? null;
  const occupied = positions.filter((position) => position.quantity > 0);

  useEffect(() => {
    if (!productId) {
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
  }, [productId]);

  function chooseProduct(next: Product) {
    setProductId(next.id);
    setQuery(next.description_es);
    setFromId("");
    setToId("");
    setDone(null);
    setError(null);
  }

  async function submit() {
    if (!product) {
      setError("Elegí un producto");
      return;
    }
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 1) {
      setError("La cantidad tiene que ser un entero mayor a 0");
      return;
    }
    const pallet = newPallet.trim();
    const destination = pallet ? `playa:${pallet}` : toId;
    if (!destination) {
      setError("Elegí el lugar de destino");
      return;
    }
    if (kind === "interno" && !fromId) {
      setError("Elegí el lugar de origen");
      return;
    }
    setPending(true);
    setError(null);
    setDone(null);
    const response = await fetch("/api/movements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        kind === "ingreso"
          ? {
              movement_type: "entrada",
              product_id: product.id,
              quantity: amount,
              location_id: destination,
              inbound_kind: "otro",
              movimiento_comentario: "Ingreso desde el menú rápido",
            }
          : {
              movement_type: "interno",
              product_id: product.id,
              quantity: amount,
              from_location_id: fromId,
              to_location_id: destination,
            },
      ),
    });
    const body = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error ?? "No se pudo registrar");
      return;
    }
    if (kind === "ingreso") {
      onStockChange?.(product.id, product.stock + amount);
    }
    setDone(
      kind === "ingreso"
        ? "Ingreso registrado."
        : "Movimiento interno registrado.",
    );
    setQuantity("1");
    setNewPallet("");
    const refreshed = await fetch(
      `/api/positions?productId=${encodeURIComponent(product.id)}`,
    );
    const next = (await refreshed.json()) as WarehousePosition[];
    setPositions(Array.isArray(next) ? next : []);
  }

  if (!canWrite(user.role)) {
    return (
      <p className="rounded-3xl border border-[#d7e4e7] bg-white p-5 text-sm text-[#5d7479]">
        Tu rol ({ROLE_LABELS[user.role]}) no puede registrar movimientos.
      </p>
    );
  }

  return (
    <section className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5">
      <div>
        <h2 className="font-heading text-xl text-[#0b1d22]">
          Registrar entradas / movimientos internos
        </h2>
        <p className="mt-1 text-sm text-[#5d7479]">
          Un ingreso suma stock en un lugar. Un movimiento interno lo pasa
          entre racks, playa y estanterías.
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Tipo de operación</legend>
        {(
          [
            ["ingreso", "Ingreso"],
            ["interno", "Movimiento interno"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
              kind === value
                ? "bg-[#0b1d22] text-white"
                : "bg-[#eef6f7] text-[#0b1d22]"
            }`}
          >
            <input
              type="radio"
              name="operation-kind"
              className="sr-only"
              checked={kind === value}
              onChange={() => {
                setKind(value);
                setDone(null);
                setError(null);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="relative">
        <Label htmlFor="register-product">Producto</Label>
        <Input
          id="register-product"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setProductId("");
          }}
          placeholder="Código o nombre (mín. 2 caracteres)"
        />
        {productId === "" && matches.length > 0 ? (
          <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-2xl border border-[#d7e4e7] bg-white shadow-lg">
            {matches.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-[#eef6f7]"
                  onClick={() => chooseProduct(item)}
                >
                  {item.description_es}
                  <span className="mt-0.5 block text-xs text-[#5d7479]">
                    {item.code} · stock {item.stock}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="w-32">
        <Label htmlFor="register-qty">Cantidad</Label>
        <Input
          id="register-qty"
          inputMode="numeric"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </div>
      {kind === "interno" ? (
        <div>
          <Label htmlFor="register-from">Origen</Label>
          <select
            id="register-from"
            value={fromId}
            onChange={(event) => setFromId(event.target.value)}
            className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
          >
            <option value="">Elegí un lugar con stock</option>
            {occupied.map((position) => (
              <option key={position.id} value={position.id}>
                {placeName(position)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div>
        <Label htmlFor="register-to">
          {kind === "ingreso" ? "Lugar del ingreso" : "Destino"}
        </Label>
        <select
          id="register-to"
          value={toId}
          onChange={(event) => setToId(event.target.value)}
          className="h-10 w-full rounded-xl border border-[#d7e4e7] bg-white px-3 text-sm"
        >
          <option value="">Elegí rack, estantería o playa</option>
          {positions.map((position) => (
            <option key={position.id} value={position.id}>
              {placeName(position)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="register-pallet">Pallet nuevo de playa</Label>
        <Input
          id="register-pallet"
          inputMode="numeric"
          value={newPallet}
          onChange={(event) => setNewPallet(event.target.value)}
          placeholder="Si lo completás, el destino es este pallet"
        />
      </div>
      <Button type="button" disabled={pending} onClick={submit}>
        Registrar
      </Button>
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
      {done ? <p className="text-sm text-[#1f6f78]">{done}</p> : null}
    </section>
  );
}
