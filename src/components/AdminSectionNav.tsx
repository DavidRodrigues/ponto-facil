import Link from "next/link";

const SECTIONS = [
  {
    id: "punches",
    href: "/admin",
    label: "Batidas de ponto",
    description: "Consultar e corrigir registros",
    icon: "🕒",
  },
  {
    id: "users",
    href: "/admin/users",
    label: "Usuários",
    description: "Criar e controlar acessos",
    icon: "👥",
  },
] as const;

export default function AdminSectionNav({
  active,
}: {
  active: "punches" | "users";
}) {
  return (
    <nav
      aria-label="Seções da administração"
      className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:grid-cols-2"
    >
      {SECTIONS.map((section) => {
        const selected = section.id === active;
        return (
          <Link
            key={section.id}
            href={section.href}
            aria-current={selected ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-4 py-3 transition ${
              selected
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg ${
                selected ? "bg-white/15" : "bg-indigo-50"
              }`}
              aria-hidden="true"
            >
              {section.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{section.label}</span>
              <span
                className={`block truncate text-xs ${
                  selected ? "text-indigo-100" : "text-slate-500"
                }`}
              >
                {section.description}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
