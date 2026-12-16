import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="card p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-600 text-2xl text-white shadow-md">
              🕒
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                PontoFácil
              </h1>
              <p className="text-sm text-slate-500">Controle de ponto da empresa</p>
            </div>
          </div>
          <LoginForm />
        </div>
        <p className="mt-4 text-center text-xs text-indigo-100/80">
          Acesso demo — admin: admin@pontofacil.app / admin123 · funcionário:
          maria@pontofacil.app / 123456
        </p>
      </div>
    </main>
  );
}
