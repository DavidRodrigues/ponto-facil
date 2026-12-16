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
      ? [
          ...LINKS,
          { href: "/admin", label: "Batidas de Ponto", icon: "⏱️" },
          { href: "/admin/users", label: "Usuários", icon: "👥" },
        ]
      : LINKS;

  const isActive = (href: string) => {
    if (href === "/" || href === "/admin") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {/* Navegação desktop */}
      <nav className="hidden items-center gap-1 lg:flex" aria-label="Navegação principal">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(link.href) ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
              isActive(link.href)
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Navegação mobile e tablet (barra inferior) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
        aria-label="Navegação principal"
      >
        <div
          className="mx-auto grid max-w-3xl"
          style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-semibold sm:text-[11px] ${
                isActive(link.href) ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span className="text-base leading-none" aria-hidden="true">
                {link.icon}
              </span>
              <span className="max-w-full truncate">{link.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
