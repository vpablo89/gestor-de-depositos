import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getSessionUser } from "@/lib/auth";

async function LoginContent() {
  await connection();
  const user = await getSessionUser();
  if (user.verified) {
    redirect("/");
  }
  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-[#5d7479]">
          Cargando…
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
