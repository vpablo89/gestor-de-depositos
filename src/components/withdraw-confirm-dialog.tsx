"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import { packageQuantityLabel } from "@/lib/presentation";
import { validateWithdrawDestination } from "@/lib/outbound";
import { MovementConfirmDialog } from "@/components/movement-confirm-dialog";
import {
  WithdrawAddProduct,
  type WithdrawCartLine,
} from "@/components/withdraw-add-product";
import {
  WithdrawDestinationFields,
  type WithdrawDestinationState,
} from "@/components/withdraw-destination-fields";
import { Button } from "@/components/ui/button";

export function WithdrawConfirmDialog({
  open,
  pending,
  lines,
  catalog,
  destination,
  error,
  onDestinationChange,
  onAddLine,
  onRemoveLine,
  onConfirm,
  onOpenChange,
}: {
  open: boolean;
  pending: boolean;
  lines: WithdrawCartLine[];
  catalog: Product[];
  destination: WithdrawDestinationState;
  error: string | null;
  onDestinationChange: (next: WithdrawDestinationState) => void;
  onAddLine: (line: WithdrawCartLine) => void;
  onRemoveLine: (productId: string) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);
  const destinationError = destination.kind
    ? validateWithdrawDestination({
        outbound_kind: destination.kind,
        cliente_nombre: destination.clienteNombre,
        movimiento_comentario: destination.comentario,
      })
    : "Seleccioná el destino de la mercadería retirada";

  return (
    <MovementConfirmDialog
      open={open}
      title="Confirmar retiro"
      pending={pending}
      confirmDisabled={Boolean(destinationError) || lines.length === 0 || adding}
      className="max-h-[min(90vh,760px)] overflow-y-auto sm:max-w-lg"
      lines={[]}
      onOpenChange={(next) => {
        if (!next) setAdding(false);
        onOpenChange(next);
      }}
      onConfirm={onConfirm}
    >
      <ul className="space-y-2">
        {lines.map((line) => (
          <li
            key={line.product.id}
            className="rounded-2xl bg-[#f7fbfc] px-4 py-3"
          >
            <p className="text-xs uppercase tracking-wide text-[#7a9095]">
              Código
            </p>
            <p className="font-medium text-[#0b1d22]">
              {line.product.numeric_code || line.product.code}
            </p>
            <p className="mt-2 text-xs uppercase tracking-wide text-[#7a9095]">
              Producto
            </p>
            <p className="font-medium break-words text-[#0b1d22]">
              {line.product.description_es}
            </p>
            <p className="mt-2 text-xs uppercase tracking-wide text-[#7a9095]">
              Cantidad
            </p>
            <p className="font-medium text-[#0b1d22]">
              {packageQuantityLabel(line.product, line.stockQuantity)}
            </p>
            <p className="mt-2 text-xs uppercase tracking-wide text-[#7a9095]">
              Se retira desde
            </p>
            <p className="font-medium text-[#0b1d22]">{line.locationLabel}</p>
            <p className="mt-2 text-xs uppercase tracking-wide text-[#7a9095]">
              Quedan en el lugar
            </p>
            <p className="font-medium text-[#0b1d22]">
              {packageQuantityLabel(
                line.product,
                Math.max(0, line.locationQuantity - line.stockQuantity),
              )}
            </p>
            {lines.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={pending}
                onClick={() => onRemoveLine(line.product.id)}
              >
                Quitar
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {adding ? (
        <WithdrawAddProduct
          catalog={catalog}
          excludedIds={lines.map((line) => line.product.id)}
          onAdd={(line) => {
            onAddLine(line);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => setAdding(true)}
        >
          Agregar producto
        </Button>
      )}
      <WithdrawDestinationFields
        idPrefix="withdraw-confirm"
        value={destination}
        onChange={onDestinationChange}
      />
      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}
    </MovementConfirmDialog>
  );
}
