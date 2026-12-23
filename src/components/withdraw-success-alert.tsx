"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function WithdrawSuccessAlert({
  open,
  summary,
  onClose,
}: {
  open: boolean;
  summary: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        role="alertdialog"
        className="bg-white sm:max-w-md"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Retiro confirmado</DialogTitle>
          <DialogDescription>
            El movimiento quedó registrado.
          </DialogDescription>
        </DialogHeader>
        {summary ? (
          <p className="whitespace-pre-line break-words rounded-2xl bg-[#f7fbfc] px-4 py-3 text-sm text-[#0b1d22]">
            {summary}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button
            type="button"
            className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
            onClick={onClose}
          >
            Aceptar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
