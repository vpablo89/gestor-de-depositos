"use client";

import {
  OTRO_COMMENT_MAX,
  WITHDRAW_DESTINATIONS,
  type WithdrawDestination,
} from "@/lib/outbound";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type WithdrawDestinationState = {
  kind: WithdrawDestination | "";
  clienteNombre: string;
  comentario: string;
};

export function WithdrawDestinationFields({
  value,
  onChange,
  idPrefix,
}: {
  value: WithdrawDestinationState;
  onChange: (next: WithdrawDestinationState) => void;
  idPrefix: string;
}) {
  return (
    <div className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-[#0b1d22]">
          Destino de la mercadería retirada
        </legend>
        <div className="flex flex-wrap gap-2">
          {WITHDRAW_DESTINATIONS.map((item) => (
            <label
              key={item.id}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${
                value.kind === item.id
                  ? "bg-[#0b1d22] text-white"
                  : "bg-[#eef6f7] text-[#0b1d22]"
              }`}
            >
              <input
                type="radio"
                name={`${idPrefix}-destination`}
                className="sr-only"
                checked={value.kind === item.id}
                onChange={() =>
                  onChange({
                    ...value,
                    kind: item.id,
                  })
                }
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      {value.kind === "cliente" ? (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-cliente`}>
            Apellido del cliente o nombre de la razón social
          </Label>
          <Input
            id={`${idPrefix}-cliente`}
            value={value.clienteNombre}
            onChange={(event) =>
              onChange({ ...value, clienteNombre: event.target.value })
            }
          />
        </div>
      ) : null}
      {value.kind === "otro" ? (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-comentario`}>
            Comentario breve (menos de 25 caracteres)
          </Label>
          <Input
            id={`${idPrefix}-comentario`}
            value={value.comentario}
            maxLength={OTRO_COMMENT_MAX}
            onChange={(event) =>
              onChange({
                ...value,
                comentario: event.target.value.slice(0, OTRO_COMMENT_MAX),
              })
            }
          />
          <p className="text-xs text-[#5d7479]">
            {value.comentario.trim().length}/{OTRO_COMMENT_MAX}
          </p>
        </div>
      ) : null}
    </div>
  );
}
