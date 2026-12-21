"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  LayoutDashboard,
  Package,
  QrCode,
  Rows3,
  ArrowLeftRight,
  ChartColumnIncreasing,
  Warehouse,
  Users,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth";
import { canManageUsers, ROLE_LABELS } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "/", label: "Panel", icon: LayoutDashboard },
  { href: "/racks", label: "Racks", icon: Warehouse },
  { href: "/estanterias", label: "Estanterías", icon: Rows3 },
  { href: "/productos", label: "Productos", icon: Package },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/metricas", label: "Métricas", icon: ChartColumnIncreasing },
  { href: "/inventario", label: "Inventario QR", icon: Boxes },
  { href: "/qr", label: "Código QR", icon: QrCode },
];

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const nav = canManageUsers(user.role)
    ? [...NAV, { href: "/usuarios", label: "Usuarios", icon: Users }]
    : NAV;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b1d22]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="group flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1f6f78] text-white shadow-[0_8px_24px_rgba(31,111,120,0.35)] transition group-hover:scale-105">
              <Warehouse className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-heading text-lg tracking-tight text-white">
                Mi Depósito
              </span>
              <span className="block text-xs text-teal-100/70">
                Control de almacén
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className="border-0 bg-white/10 text-teal-50"
            >
              {ROLE_LABELS[user.role]}
            </Badge>
            <span className="hidden text-sm text-teal-100/80 sm:inline">
              {user.name}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void logout()}
              className="text-teal-50 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 pb-2 sm:px-6">
          {nav.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm transition",
                  active
                    ? "bg-[#f0b429] text-[#1a1200] font-medium"
                    : "text-teal-50/80 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
