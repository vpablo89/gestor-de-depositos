import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/lib/auth";

async function ShellWithSession({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await getSessionUser();
  if (!user.verified) {
    redirect("/login");
  }
  return <AppShell user={user}>{children}</AppShell>;
}

export function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-[#5d7479]">
          Cargando depósito…
        </div>
      }
    >
      <ShellWithSession>{children}</ShellWithSession>
    </Suspense>
  );
}
