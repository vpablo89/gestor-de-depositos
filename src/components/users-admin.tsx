"use client";

import { useEffect, useState, useTransition } from "react";
import { ROLE_LABELS } from "@/lib/roles";
import type { AppRole, AppUser } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const ROLES = Object.keys(ROLE_LABELS) as AppRole[];

export function UsersAdmin() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function loadUsers() {
    const res = await fetch("/api/users");
    const data = await res.json().catch(() => []);
    if (!res.ok) {
      setError(data.error || "No se pudieron cargar los usuarios");
      return;
    }
    setUsers(data);
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  function onCreate(formData: FormData) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          display_name: String(formData.get("display_name") ?? ""),
          email: String(formData.get("email") ?? ""),
          password: String(formData.get("password") ?? ""),
          role: String(formData.get("role") ?? ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo crear el usuario");
        return;
      }
      (document.getElementById("create-user-form") as HTMLFormElement | null)?.reset();
      await loadUsers();
    });
  }

  function onChangeRole(id: string, role: string) {
    startTransition(async () => {
      setError(null);
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo actualizar el rol");
        return;
      }
      await loadUsers();
    });
  }

  return (
    <div className="space-y-6">
      <form
        id="create-user-form"
        action={onCreate}
        className="space-y-4 rounded-3xl border border-[#d7e4e7] bg-white p-5"
      >
        <h2 className="font-heading text-xl text-[#0b1d22]">Nuevo usuario</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="display_name">Nombre</Label>
            <Input id="display_name" name="display_name" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" name="password" type="password" required minLength={6} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role">Rol</Label>
            <select
              id="role"
              name="role"
              defaultValue="operario"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Crear usuario"}
        </Button>
      </form>

      {error ? <p className="text-sm text-[#c45c26]">{error}</p> : null}

      <div className="overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[#f3f8f9] text-[#5d7479]">
              <tr>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Rol</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-[#e7eff1]">
                  <td className="px-4 py-3 font-medium text-[#0b1d22]">
                    {user.display_name}
                  </td>
                  <td className="px-4 py-3 text-[#5d7479]">{user.email}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                      <select
                        value={user.role}
                        disabled={pending}
                        onChange={(event) => onChangeRole(user.id, event.target.value)}
                        className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
