import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { PageFrame } from "@/components/page-frame";
import { UsersAdmin } from "@/components/users-admin";
import { getSessionUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/roles";

async function UsersContent() {
  await connection();
  const user = await getSessionUser();
  if (!canManageUsers(user.role)) {
    redirect("/");
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[#1f6f78]">
          Accesos
        </p>
        <h1 className="font-heading text-3xl text-[#0b1d22] sm:text-4xl">
          Usuarios y roles
        </h1>
        <p className="max-w-2xl text-[#5d7479]">
          El administrador puede crear usuarios y asignarles un rol del depósito.
        </p>
      </header>
      <UsersAdmin />
    </div>
  );
}

export default function UsersPage() {
  return (
    <PageFrame>
      <Suspense fallback={<p className="text-[#5d7479]">Cargando usuarios…</p>}>
        <UsersContent />
      </Suspense>
    </PageFrame>
  );
}
