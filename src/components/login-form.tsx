"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(formData.get("email") ?? ""),
          password: String(formData.get("password") ?? ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo iniciar sesión");
        return;
      }
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[#edf3f4] px-4">
      <form
        action={onSubmit}
        className="w-full max-w-md space-y-5 rounded-3xl border border-[#d7e4e7] bg-white p-6 shadow-[0_18px_50px_rgba(11,29,34,0.08)]"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#1f6f78] text-white">
            <Warehouse className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-heading text-2xl text-[#0b1d22]">Mi Depósito</h1>
            <p className="text-sm text-[#5d7479]">Iniciá sesión para continuar</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            placeholder="nombre@empresa.com"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>

        {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}

        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending ? "Ingresando…" : "Iniciar sesión"}
        </Button>
      </form>
    </div>
  );
}
