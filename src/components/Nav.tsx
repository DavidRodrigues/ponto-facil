"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Registrar", icon: "🕒" },
  { href: "/history", label: "Histórico", icon: "📋" },
  { href: "/reports", label: "Relatórios", icon: "📊" },
];

export default function Nav({ role }: { role: string }) {
  const pathname = usePathname();
  const links =
    role === "admin"
      ? [...LINKS, { href: "/admin", label: "Admin", icon: "🛠️" }]
      : LINKS;
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      {/* navegação desktop */}
      <nav className="hidden items-center gap-1 sm:flex">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
              isActive(l.href)
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      {/* navegação mobile (barra inferior) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden">
        <div className="mx-auto grid max-w-5xl grid-cols-4">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                isActive(l.href) ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span className="text-base leading-none">{l.icon}</span>
              {l.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
