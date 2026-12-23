import { format } from "date-fns";
import { es } from "date-fns/locale";
import { withdrawnQuantityLabel } from "@/lib/presentation";
import type { OutboundKind, Product } from "@/lib/types";

export const WITHDRAW_DESTINATIONS = [
  { id: "cliente", label: "Cliente" },
  { id: "ferreteria", label: "Para ferretería" },
  { id: "otro", label: "Otro" },
] as const;

export type WithdrawDestination = (typeof WITHDRAW_DESTINATIONS)[number]["id"];

export const OTRO_COMMENT_MAX = 24;

export const OUTBOUND_KINDS: OutboundKind[] = [
  "ferreteria",
  "cliente",
  "sucursal",
  "consumo_interno",
  "otro",
];

export function isOutboundKind(value: string): value is OutboundKind {
  return OUTBOUND_KINDS.includes(value as OutboundKind);
}

export function isWithdrawDestination(
  value: string,
): value is WithdrawDestination {
  return WITHDRAW_DESTINATIONS.some((item) => item.id === value);
}

export function outboundDestinationLabel(input: {
  outbound_kind?: string | null;
  cliente_nombre?: string | null;
  movimiento_comentario?: string | null;
}): string {
  const kind = input.outbound_kind ?? "";
  if (kind === "cliente") {
    const name = String(input.cliente_nombre ?? "").trim();
    return name ? `Cliente: ${name}` : "Cliente";
  }
  if (kind === "ferreteria") return "Para ferretería";
  if (kind === "otro") {
    const comment = String(input.movimiento_comentario ?? "").trim();
    return comment ? `Otro: ${comment}` : "Otro";
  }
  if (kind === "sucursal") return "Envío a otra sucursal";
  if (kind === "consumo_interno") return "Consumo interno";
  return kind;
}

export function withdrawDestinationPhrase(input: {
  outbound_kind?: string | null;
  cliente_nombre?: string | null;
  movimiento_comentario?: string | null;
}): string {
  const kind = input.outbound_kind ?? "";
  if (kind === "ferreteria") return "para ferretería";
  if (kind === "cliente") {
    const name = String(input.cliente_nombre ?? "").trim();
    return name ? `para cliente ${name}` : "para cliente";
  }
  if (kind === "otro") {
    const comment = String(input.movimiento_comentario ?? "").trim();
    return comment ? `para ${comment}` : "para otro";
  }
  const label = outboundDestinationLabel(input).trim();
  return label ? `para ${label.toLowerCase()}` : "";
}

export type WithdrawSuccessMeta = {
  personName: string;
  createdAt: string;
  movementNumbers: number[];
};

export function formatMovementNumbers(numbers: number[]): string {
  const unique = [...new Set(numbers.filter((value) => value > 0))];
  if (unique.length === 0) return "";
  if (unique.length === 1) return `Movimiento Nº ${unique[0]}`;
  return `Movimientos Nº ${unique.join(", ")}`;
}

export function formatMovementWhen(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return createdAt;
  return format(date, "dd/MM/yyyy HH:mm", { locale: es });
}

export function withdrawSuccessSummary(
  lines: Array<{
    product: Pick<
      Product,
      | "numeric_code"
      | "code"
      | "description_es"
      | "presentation"
      | "content_unit"
      | "content_amount"
      | "stock"
    >;
    stockQuantity: number;
  }>,
  destination: {
    kind: string;
    clienteNombre: string;
    comentario: string;
  },
  meta?: WithdrawSuccessMeta,
): string {
  const phrase = withdrawDestinationPhrase({
    outbound_kind: destination.kind,
    cliente_nombre: destination.clienteNombre,
    movimiento_comentario: destination.comentario,
  });
  const productLines = lines.map((line) => {
    const code = line.product.numeric_code || line.product.code;
    const description = line.product.description_es.trim();
    const quantity = withdrawnQuantityLabel(line.product, line.stockQuantity);
    return [code, description, `${quantity} ${phrase}`.trim()]
      .filter(Boolean)
      .join(", ");
  });
  const header = meta ? formatMovementNumbers(meta.movementNumbers) : "";
  const footer = meta
    ? [
        meta.personName.trim() ? `Usuario: ${meta.personName.trim()}` : "",
        meta.createdAt ? formatMovementWhen(meta.createdAt) : "",
      ].filter(Boolean)
    : [];
  return [header, ...productLines, ...footer].filter(Boolean).join("\n");
}

export type RegisteredWithdrawMovement = {
  movement_number: number;
  created_at: string;
  person_name: string;
};

export function withdrawSuccessMeta(
  movements: RegisteredWithdrawMovement[] | undefined,
  fallbackName: string,
): WithdrawSuccessMeta {
  const first = movements?.[0];
  return {
    personName: first?.person_name?.trim() || fallbackName,
    createdAt: first?.created_at || new Date().toISOString(),
    movementNumbers: (movements ?? [])
      .map((item) => Number(item.movement_number))
      .filter((value) => Number.isFinite(value) && value > 0),
  };
}

export function validateWithdrawDestination(input: {
  outbound_kind: string;
  cliente_nombre?: string;
  movimiento_comentario?: string;
}): string | null {
  if (!isOutboundKind(input.outbound_kind)) {
    return "Seleccione el destino de la mercadería retirada";
  }
  if (input.outbound_kind === "cliente") {
    if (!String(input.cliente_nombre ?? "").trim()) {
      return "Ingresá el apellido del cliente o el nombre de la razón social";
    }
  }
  if (input.outbound_kind === "otro") {
    const comment = String(input.movimiento_comentario ?? "").trim();
    if (!comment) {
      return "Completá un comentario breve para el destino Otro";
    }
    if (comment.length > OTRO_COMMENT_MAX) {
      return "El comentario tiene que tener menos de 25 caracteres";
    }
  }
  return null;
}
