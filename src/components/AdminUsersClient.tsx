"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import AdminSectionNav from "@/components/AdminSectionNav";
import { api } from "@/lib/client";
import type { UserDTO } from "@/lib/dto";
import { fmtDateTime } from "@/lib/format";

type Role = "employee" | "admin";
type RoleFilter = "all" | Role;
type StatusFilter = "all" | "active" | "inactive";
type SortKey = "name" | "newest" | "punches";
type Notice = { kind: "ok" | "err"; text: string } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return `${parts[0][0]}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
}

function roleLabel(role: string): string {
  return role === "admin" ? "Administrador" : "Funcionário";
}

function formatDate(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

export default function AdminUsersClient({
  adminId,
  initialUsers,
  tz,
}: {
  adminId: string;
  initialUsers: UserDTO[];
  tz: string;
}) {
  const [users, setUsers] = useState<UserDTO[]>(initialUsers);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserDTO | null>(null);
  const [deleting, setDeleting] = useState<UserDTO | null>(null);

  const refresh = useCallback(async () => {
    const data = await api<{ users: UserDTO[] }>("/api/admin/users");
    setUsers(data.users);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 6500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter((user) => user.active).length,
      inactive: users.filter((user) => !user.active).length,
      employees: users.filter((user) => user.role === "employee").length,
      admins: users.filter((user) => user.role === "admin").length,
    }),
    [users],
  );

  const filteredUsers = useMemo(() => {
    const needle = normalize(query);
    const filtered = users.filter((user) => {
      const matchesQuery =
        !needle ||
        normalize(
          `${user.name} ${user.email} ${roleLabel(user.role)} ${user.active ? "ativo" : "inativo"}`,
        ).includes(needle);
      const matchesRole = roleFilter === "all" || user.role === roleFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? user.active : !user.active);
      return matchesQuery && matchesRole && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "newest") {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      if (sort === "punches") {
        return (
          (b.punchesCount ?? 0) - (a.punchesCount ?? 0) ||
          a.name.localeCompare(b.name, "pt-BR")
        );
      }
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [query, roleFilter, sort, statusFilter, users]);

  const filtersActive =
    query.trim().length > 0 || roleFilter !== "all" || statusFilter !== "all";

  function clearFilters() {
    setQuery("");
    setRoleFilter("all");
    setStatusFilter("all");
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refresh();
    } catch (error) {
      setNotice({
        kind: "err",
        text:
          error instanceof Error
            ? error.message
            : "Não foi possível atualizar a lista de usuários.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  async function afterSave(message: string) {
    setCreating(false);
    setEditing(null);
    try {
      await refresh();
      setNotice({ kind: "ok", text: message });
    } catch {
      setNotice({
        kind: "err",
        text: "A alteração foi salva, mas a lista não pôde ser atualizada. Recarregue a página.",
      });
    }
  }

  async function toggleActive(user: UserDTO) {
    if (busyId || user.id === adminId) return;
    setBusyId(user.id);
    setNotice(null);
    try {
      await api(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !user.active }),
      });
      await refresh();
      setNotice({
        kind: "ok",
        text: user.active
          ? `${user.name} foi desativado(a) e as sessões abertas foram encerradas.`
          : `${user.name} foi ativado(a) e já pode acessar o sistema.`,
      });
    } catch (error) {
      setNotice({
        kind: "err",
        text:
          error instanceof Error
            ? error.message
            : "Não foi possível alterar o status do usuário.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting || busyId) return;
    const user = deleting;
    setBusyId(user.id);
    setNotice(null);
    try {
      await api(`/api/admin/users/${user.id}`, { method: "DELETE" });
      setDeleting(null);
      await refresh();
      setNotice({ kind: "ok", text: `${user.name} foi excluído(a).` });
    } catch (error) {
      setDeleting(null);
      setNotice({
        kind: "err",
        text:
          error instanceof Error
            ? error.message
            : "Não foi possível excluir o usuário.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">
            Administração
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Gerenciar usuários
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Cadastre funcionários e administradores, altere perfis e controle
            quem pode acessar o PontoFácil.
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            className="btn btn-secondary flex-1 sm:flex-none"
            onClick={handleRefresh}
            disabled={refreshing || busyId !== null}
          >
            <span aria-hidden="true" className={refreshing ? "animate-spin" : ""}>
              ↻
            </span>
            {refreshing ? "Atualizando…" : "Atualizar"}
          </button>
          <button
            type="button"
            className="btn btn-primary flex-1 sm:flex-none"
            onClick={() => setCreating(true)}
          >
            <span aria-hidden="true">＋</span> Novo usuário
          </button>
        </div>
      </header>

      <AdminSectionNav active="users" />

      {notice && (
        <div
          role={notice.kind === "err" ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <p>{notice.text}</p>
          <button
            type="button"
            className="shrink-0 rounded-lg px-2 text-lg leading-none opacity-60 transition hover:opacity-100"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Resumo dos usuários"
      >
        <StatCard icon="👥" label="Total de usuários" value={stats.total} />
        <StatCard
          icon="✓"
          label="Contas ativas"
          value={stats.active}
          detail={stats.inactive ? `${stats.inactive} inativa(s)` : "Nenhuma inativa"}
          tone="emerald"
        />
        <StatCard icon="🧑‍💼" label="Funcionários" value={stats.employees} />
        <StatCard icon="🛡️" label="Administradores" value={stats.admins} tone="indigo" />
      </section>

      <section className="card p-4 sm:p-5" aria-label="Buscar e filtrar usuários">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_180px_160px_190px]">
          <div>
            <label className="label" htmlFor="users-search">
              Buscar
            </label>
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              >
                ⌕
              </span>
              <input
                id="users-search"
                type="search"
                className="input pl-10"
                placeholder="Nome ou e-mail…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="users-role-filter">
              Perfil
            </label>
            <select
              id="users-role-filter"
              className="input"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}
            >
              <option value="all">Todos</option>
              <option value="employee">Funcionários</option>
              <option value="admin">Administradores</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="users-status-filter">
              Status
            </label>
            <select
              id="users-status-filter"
              className="input"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            >
              <option value="all">Todos</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="users-sort">
              Ordenar por
            </label>
            <select
              id="users-sort"
              className="input"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
            >
              <option value="name">Nome (A–Z)</option>
              <option value="newest">Cadastro mais recente</option>
              <option value="punches">Mais batidas</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <p>
            Mostrando{" "}
            <strong className="text-slate-800">{filteredUsers.length}</strong> de{" "}
            <strong className="text-slate-800">{users.length}</strong>{" "}
            {users.length === 1 ? "usuário" : "usuários"}.
          </p>
          {filtersActive && (
            <button
              type="button"
              className="font-semibold text-indigo-700 hover:text-indigo-500"
              onClick={clearFilters}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {filteredUsers.length === 0 ? (
        <section className="card px-6 py-12 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-2xl">
            👥
          </div>
          <h2 className="mt-4 font-bold text-slate-900">
            {users.length === 0 ? "Nenhum usuário cadastrado" : "Nenhum usuário encontrado"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {users.length === 0
              ? "Cadastre a primeira pessoa para começar a controlar os acessos."
              : "Tente outro nome ou e-mail, ou limpe os filtros selecionados."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {filtersActive && (
              <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                Limpar filtros
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCreating(true)}
            >
              Novo usuário
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="card hidden overflow-hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead className="border-b border-slate-100 bg-slate-50/70">
                  <tr>
                    <th className="th">Usuário</th>
                    <th className="th">Perfil</th>
                    <th className="th">Status</th>
                    <th className="th">Batidas</th>
                    <th className="th">Última batida</th>
                    <th className="th">Cadastro</th>
                    <th className="th text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="transition hover:bg-slate-50/70">
                      <td className="td py-3.5">
                        <UserIdentity user={user} isSelf={user.id === adminId} />
                      </td>
                      <td className="td">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="td">
                        <StatusBadge active={user.active} />
                      </td>
                      <td className="td font-semibold text-slate-900">
                        {user.punchesCount ?? 0}
                      </td>
                      <td className="td whitespace-nowrap text-slate-500">
                        {user.lastPunchAt ? fmtDateTime(user.lastPunchAt, tz) : "Nenhuma"}
                      </td>
                      <td className="td whitespace-nowrap text-slate-500">
                        {formatDate(user.createdAt, tz)}
                      </td>
                      <td className="td">
                        <UserActions
                          user={user}
                          isSelf={user.id === adminId}
                          busy={busyId !== null}
                          busyThisUser={busyId === user.id}
                          align="right"
                          onEdit={() => setEditing(user)}
                          onToggle={() => toggleActive(user)}
                          onDelete={() => setDeleting(user)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid gap-3 lg:hidden" aria-label="Lista de usuários">
            {filteredUsers.map((user) => (
              <article key={user.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <UserIdentity user={user} isSelf={user.id === adminId} />
                  <StatusBadge active={user.active} />
                </div>
                <div className="mt-3">
                  <RoleBadge role={user.role} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Batidas
                    </dt>
                    <dd className="mt-0.5 font-bold text-slate-800">
                      {user.punchesCount ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Cadastro
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-700">
                      {formatDate(user.createdAt, tz)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Última batida
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-700">
                      {user.lastPunchAt
                        ? fmtDateTime(user.lastPunchAt, tz)
                        : "Nenhuma batida registrada"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <UserActions
                    user={user}
                    isSelf={user.id === adminId}
                    busy={busyId !== null}
                    busyThisUser={busyId === user.id}
                    onEdit={() => setEditing(user)}
                    onToggle={() => toggleActive(user)}
                    onDelete={() => setDeleting(user)}
                  />
                </div>
              </article>
            ))}
          </section>
        </>
      )}

      <p className="text-xs leading-5 text-slate-400">
        Por segurança, você não pode desativar, excluir ou remover o perfil de
        administrador da própria conta. Desativar outra pessoa ou redefinir a
        senha dela também encerra as sessões abertas.
      </p>

      {creating && (
        <UserFormModal
          adminId={adminId}
          onClose={() => setCreating(false)}
          onSaved={afterSave}
        />
      )}
      {editing && (
        <UserFormModal
          user={editing}
          adminId={adminId}
          onClose={() => setEditing(null)}
          onSaved={afterSave}
        />
      )}
      {deleting && (
        <DeleteUserModal
          user={deleting}
          busy={busyId === deleting.id}
          onClose={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  detail,
  tone = "slate",
}: {
  icon: string;
  label: string;
  value: number;
  detail?: string;
  tone?: "slate" | "emerald" | "indigo";
}) {
  const iconClasses = {
    slate: "bg-slate-100 text-slate-700",
    emerald: "bg-emerald-100 text-emerald-700",
    indigo: "bg-indigo-100 text-indigo-700",
  }[tone];

  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconClasses}`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-500">{label}</p>
          <p className="text-2xl font-extrabold leading-tight text-slate-900">{value}</p>
        </div>
      </div>
      {detail && <p className="mt-2 text-xs text-slate-400">{detail}</p>}
    </div>
  );
}

function UserIdentity({ user, isSelf }: { user: UserDTO; isSelf: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
          !user.active
            ? "bg-slate-200 text-slate-500"
            : user.role === "admin"
              ? "bg-indigo-600 text-white"
              : "bg-indigo-100 text-indigo-700"
        }`}
        aria-hidden="true"
      >
        {initials(user.name)}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold text-slate-900">{user.name}</p>
          {isSelf && (
            <span className="badge bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-700">
              você
            </span>
          )}
        </div>
        <p className="truncate text-xs text-slate-500">{user.email}</p>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`badge ${
        role === "admin"
          ? "bg-indigo-100 text-indigo-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {role === "admin" ? "🛡️" : "🧑‍💼"} {roleLabel(role)}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`badge ${
        active ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`}
        aria-hidden="true"
      />
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

function UserActions({
  user,
  isSelf,
  busy,
  busyThisUser,
  align = "left",
  onEdit,
  onToggle,
  onDelete,
}: {
  user: UserDTO;
  isSelf: boolean;
  busy: boolean;
  busyThisUser: boolean;
  align?: "left" | "right";
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={`flex flex-wrap gap-1.5 ${align === "right" ? "justify-end" : ""}`}
    >
      <button
        type="button"
        className="btn btn-secondary px-3 py-1.5 text-xs"
        onClick={onEdit}
        disabled={busy}
      >
        Editar
      </button>
      <button
        type="button"
        className="btn btn-ghost px-3 py-1.5 text-xs"
        onClick={onToggle}
        disabled={busy || isSelf}
        title={isSelf ? "Você não pode desativar a própria conta" : undefined}
      >
        {busyThisUser ? "Aguarde…" : user.active ? "Desativar" : "Ativar"}
      </button>
      <button
        type="button"
        className="btn btn-ghost px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
        onClick={onDelete}
        disabled={busy || isSelf}
        title={isSelf ? "Você não pode excluir a própria conta" : undefined}
      >
        Excluir
      </button>
    </div>
  );
}

function ModalShell({
  children,
  onClose,
  labelledBy,
  closeDisabled = false,
}: {
  children: ReactNode;
  onClose: () => void;
  labelledBy: string;
  closeDisabled?: boolean;
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !closeDisabled) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [closeDisabled, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose();
      }}
    >
      <div
        className="card mx-auto my-4 w-full max-w-xl shadow-2xl sm:my-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        {children}
      </div>
    </div>
  );
}

function UserFormModal({
  user,
  adminId,
  onClose,
  onSaved,
}: {
  user?: UserDTO;
  adminId: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const isSelf = user?.id === adminId;
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<Role>(user?.role === "admin" ? "admin" : "employee");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      setError("Informe o nome completo do usuário.");
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError("Informe um e-mail válido.");
      return;
    }
    if (!user && password.length < 6) {
      setError("A senha inicial deve ter ao menos 6 caracteres.");
      return;
    }
    if (password && password.length < 6) {
      setError("A nova senha deve ter ao menos 6 caracteres.");
      return;
    }
    if (!password && confirmPassword) {
      setError("Informe a nova senha ou limpe o campo de confirmação.");
      return;
    }
    if (password !== confirmPassword) {
      setError("A confirmação não coincide com a senha informada.");
      return;
    }

    setSaving(true);
    try {
      if (user) {
        await api(`/api/admin/users/${user.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            role,
            active,
            ...(password ? { password } : {}),
          }),
        });
        await onSaved(
          password && !isSelf
            ? `${cleanName} foi atualizado(a), a senha foi redefinida e as sessões antigas foram encerradas.`
            : `${cleanName} foi atualizado(a) com sucesso.`,
        );
      } else {
        await api("/api/admin/users", {
          method: "POST",
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            password,
            role,
            active,
          }),
        });
        await onSaved(
          active
            ? `${cleanName} foi cadastrado(a) e já pode acessar o sistema.`
            : `${cleanName} foi cadastrado(a) como inativo(a).`,
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Não foi possível salvar o usuário.",
      );
      setSaving(false);
    }
  }

  return (
    <ModalShell onClose={onClose} labelledBy="user-form-title" closeDisabled={saving}>
      <form onSubmit={submit}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
          <div>
            <h2 id="user-form-title" className="text-xl font-extrabold text-slate-900">
              {user ? "Editar usuário" : "Novo usuário"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {user
                ? "Atualize os dados, o perfil ou o acesso desta conta."
                : "Crie uma conta e defina o que esta pessoa poderá fazer."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost h-9 w-9 shrink-0 p-0 text-xl"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {isSelf && (
            <p className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm leading-6 text-indigo-800">
              Esta é a sua conta. Para evitar que você perca o acesso, o perfil
              de administrador e o status ativo estão protegidos.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="user-form-name">
                Nome completo
              </label>
              <input
                id="user-form-name"
                className="input"
                autoComplete="name"
                placeholder="Ex.: Ana Pereira"
                maxLength={120}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="user-form-email">
                E-mail de acesso
              </label>
              <input
                id="user-form-email"
                type="email"
                className="input"
                autoComplete="email"
                placeholder="ana@empresa.com"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="user-form-role">
                Perfil
              </label>
              <select
                id="user-form-role"
                className="input disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                value={role}
                disabled={isSelf}
                onChange={(event) => setRole(event.target.value as Role)}
              >
                <option value="employee">Funcionário</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="user-form-status">
                Status
              </label>
              <select
                id="user-form-status"
                className="input disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                value={active ? "active" : "inactive"}
                disabled={isSelf}
                onChange={(event) => setActive(event.target.value === "active")}
              >
                <option value="active">Ativo — pode acessar</option>
                <option value="inactive">Inativo — acesso bloqueado</option>
              </select>
            </div>
          </div>

          <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">
            {role === "admin"
              ? "Administradores podem gerenciar usuários, corrigir batidas e consultar relatórios de toda a empresa."
              : "Funcionários acessam somente o próprio ponto, histórico e relatório."}
          </p>

          <div className="border-t border-slate-100 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {user ? "Redefinir senha" : "Senha de acesso"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {user
                    ? "Deixe em branco para manter a senha atual."
                    : "Compartilhe esta senha inicial por um canal seguro."}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-500">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                  checked={showPasswords}
                  onChange={(event) => setShowPasswords(event.target.checked)}
                />
                Mostrar
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="user-form-password">
                  {user ? "Nova senha (opcional)" : "Senha inicial"}
                </label>
                <input
                  id="user-form-password"
                  type={showPasswords ? "text" : "password"}
                  className="input"
                  autoComplete="new-password"
                  placeholder={user ? "Manter senha atual" : "Mínimo de 6 caracteres"}
                  maxLength={128}
                  required={!user}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="user-form-password-confirm">
                  Confirmar senha
                </label>
                <input
                  id="user-form-password-confirm"
                  type={showPasswords ? "text" : "password"}
                  className="input"
                  autoComplete="new-password"
                  placeholder={user && !password ? "—" : "Repita a senha"}
                  maxLength={128}
                  required={!user || password.length > 0}
                  disabled={Boolean(user && !password)}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 p-5 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving
              ? "Salvando…"
              : user
                ? "Salvar alterações"
                : "Cadastrar usuário"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function DeleteUserModal({
  user,
  busy,
  onClose,
  onConfirm,
}: {
  user: UserDTO;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const punches = user.punchesCount ?? 0;

  return (
    <ModalShell onClose={onClose} labelledBy="delete-user-title" closeDisabled={busy}>
      <div className="p-5 sm:p-6">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-100 text-xl">
          ⚠️
        </div>
        <h2 id="delete-user-title" className="mt-4 text-xl font-extrabold text-slate-900">
          Excluir {user.name}?
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Esta ação não pode ser desfeita. A conta{" "}
          <strong className="text-slate-700">{user.email}</strong>, as sessões e{" "}
          <strong className="text-slate-700">
            {punches} {punches === 1 ? "batida registrada" : "batidas registradas"}
          </strong>{" "}
          serão removidas permanentemente.
        </p>
        <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">
          Se a pessoa só precisa perder o acesso temporariamente, cancele e use
          a opção “Desativar”. Assim, o histórico de ponto continua preservado.
        </p>
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 p-5 sm:flex-row sm:justify-end sm:px-6">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
          {busy ? "Excluindo…" : "Excluir definitivamente"}
        </button>
      </div>
    </ModalShell>
  );
}
