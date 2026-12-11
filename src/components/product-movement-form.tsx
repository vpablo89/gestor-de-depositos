"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { Product, ProductLocation } from "@/lib/types";
import type { SessionUser } from "@/lib/auth";
import { canWrite, ROLE_LABELS } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Operator = {
  identity_sub: string;
  display_name: string;
  role: string;
  role_label: string;
};

export function ProductMovementForm({
  product,
  user,
  onDone,
}: {
  product: Product;
  user: SessionUser;
  onDone: (stock: number) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [movementType, setMovementType] = useState<"entrada" | "salida">(
    "entrada",
  );
  const [locations, setLocations] = useState<ProductLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationLabel, setLocationLabel] = useState("");
  const [operators, setOperators] = useState<Operator[]>([]);
  const [personSub, setPersonSub] = useState(user.sub ?? "");
  const [inboundKind, setInboundKind] = useState<"proveedor" | "otro">(
    "proveedor",
  );
  const [outboundKind, setOutboundKind] = useState<
    "ferreteria" | "cliente" | "sucursal" | "consumo_interno"
  >("ferreteria");

  useEffect(() => {
    let cancelled = false;
    setLocationsLoading(true);
    setLocationLabel("");
    Promise.all([
      fetch(`/api/products/${product.id}/locations`).then((r) => r.json()),
      fetch("/api/operators").then((r) => r.json()),
    ])
      .then(([locs, ops]) => {
        if (cancelled) return;
        const locationList = Array.isArray(locs) ? locs : [];
        setLocations(locationList);
        if (locationList[0]) setLocationLabel(locationList[0].label);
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
          setLocations([]);
          setOperators([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLocationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id, user.sub, user.role]);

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

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      setError(null);
      setOk(null);

      if (!locationLabel) {
        setError("No hay ubicaciones con este producto para seleccionar");
        return;
      }

      const quantity = Number(formData.get("quantity"));
      const res = await fetch("/api/movements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          movement_type: movementType,
          product_id: product.id,
          quantity,
          person_name: selectedPerson.display_name,
          person_role: selectedPerson.role_label,
          person_sub: selectedPerson.identity_sub,
          location_label: locationLabel,
          inbound_kind: movementType === "entrada" ? inboundKind : null,
          remito_fecha: formData.get("remito_fecha"),
          remito_numero: formData.get("remito_numero"),
          remito_detalle: formData.get("remito_detalle"),
          outbound_kind: movementType === "salida" ? outboundKind : null,
          cliente_nombre: formData.get("cliente_nombre"),
          movimiento_comentario: formData.get("movimiento_comentario"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el movimiento");
        return;
      }
      const nextStock =
        movementType === "entrada"
          ? product.stock + quantity
          : product.stock - quantity;
      onDone(nextStock);
      setOk("Movimiento registrado correctamente");
    });
  }

  return (
    <form
      action={onSubmit}
      className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
    >
      <h3 className="font-heading text-xl text-[#0b1d22]">
        Registrar movimiento
      </h3>
      <p className="text-sm text-[#5d7479]">
        Producto fijo:{" "}
        <span className="font-medium text-[#0b1d22]">
          {product.code} · {product.description_es}
        </span>
      </p>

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
              setOk(null);
            }}
          >
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="panel_quantity">Cantidad</Label>
          <Input
            id="panel_quantity"
            name="quantity"
            type="number"
            min={1}
            defaultValue={1}
            required
          />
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

        <div className="space-y-1.5">
          <Label htmlFor="panel_location">Ubicación</Label>
          <select
            id="panel_location"
            className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            required
            disabled={locationsLoading || locations.length === 0}
          >
            {locationsLoading ? (
              <option value="">Cargando ubicaciones…</option>
            ) : locations.length === 0 ? (
              <option value="">Sin posiciones con este producto</option>
            ) : (
              locations.map((loc) => (
                <option key={loc.id} value={loc.label}>
                  {loc.label} ({loc.quantity} u.)
                </option>
              ))
            )}
          </select>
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
                  e.target.value === "otro" ? "otro" : "proveedor",
                )
              }
            >
              <option value="proveedor">Ingreso de proveedor (remito)</option>
              <option value="otro">Otro tipo de ingreso</option>
            </select>
          </div>
          {inboundKind === "proveedor" ? (
            <div className="grid gap-3 sm:grid-cols-2">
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
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="remito_detalle">Detalle de la mercadería</Label>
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
      {ok ? <p className="text-sm text-[#1f6f78]">{ok}</p> : null}
      <Button
        type="submit"
        disabled={pending || locations.length === 0}
        className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
      >
        {pending ? "Guardando…" : "Registrar movimiento"}
      </Button>
    </form>
  );
}
