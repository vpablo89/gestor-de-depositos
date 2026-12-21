"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type MovementDetailLine = {
  label: string;
  value: string;
};

export function MovementConfirmDialog({
  open,
  title,
  lines,
  pending = false,
  onConfirm,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  lines: MovementDetailLine[];
  pending?: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="bg-white sm:max-w-md"
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Revisá el detalle. El movimiento se registra solo si lo confirmás.
          </DialogDescription>
        </DialogHeader>
        <dl className="space-y-3 rounded-2xl bg-[#f7fbfc] px-4 py-3">
          {lines.map((line) => (
            <div key={line.label}>
              <dt className="text-xs uppercase tracking-wide text-[#7a9095]">
                {line.label}
              </dt>
              <dd className="font-medium break-words text-[#0b1d22]">
                {line.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
          >
            {pending ? "Guardando…" : "Confirmar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
