import type { ReactNode } from "react";
import type { AuthUser } from "@/lib/auth";
import LogoutButton from "./LogoutButton";
import Nav from "./Nav";

export default function AppShell({
  user,
  children,
}: {
  user: AuthUser;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3 sm:gap-4">
          <a
            href="/"
            className="flex shrink-0 items-center gap-2 text-lg font-extrabold tracking-tight text-indigo-700"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-lg text-white shadow-sm">
              🕒
            </span>
            <span className="hidden xs:inline sm:inline">PontoFácil</span>
          </a>
          <Nav role={user.role} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold leading-tight">{user.name}</p>
              <p className="text-xs text-slate-500">
                {user.role === "admin" ? "Administrador" : "Funcionário"}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:pb-10">
        {children}
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-400">
        PontoFácil · controle de ponto · seus dados são armazenados com segurança
      </footer>
    </div>
  );
}
