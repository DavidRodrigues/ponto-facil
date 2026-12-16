"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { UserDTO } from "@/lib/dto";

export default function UsersManager({
  adminId,
  initialUsers,
}: {
  adminId: string;
  initialUsers: UserDTO[];
}) {
  const [users, setUsers] = useState<UserDTO[]>(initialUsers);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("employee");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<UserDTO | null>(null);

  const refresh = useCallback(async () => {
    const data = await api<{ users: UserDTO[] }>("/api/admin/users");
    setUsers(data.users);
  }, []);

  // busca os dados completos (com nº de batidas) ao montar
  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [users, search]);

  async function createUser() {
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      await api("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
      setName("");
      setEmail("");
      setPassword("");
      setRole("employee");
      setMsg({ kind: "ok", text: "Usuário criado com sucesso." });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao criar usuário.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(u: UserDTO) {
    try {
      await api(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !u.active }),
      });
      setMsg({
        kind: "ok",
        text: `${u.name} ${u.active ? "desativado(a)" : "ativado(a)"}.`,
      });
      await refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Erro na operação." });
    }
  }

  async function resetPassword(u: UserDTO) {
    const pwd = window.prompt(`Nova senha para ${u.name} (mín. 6 caracteres):`);
    if (!pwd || pwd.length < 6) return;
    try {
      await api(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ password: pwd }),
      });
      setMsg({ kind: "ok", text: `Senha de ${u.name} redefinida.` });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Erro ao redefinir senha." });
    }
  }

  async function removeUser(u: UserDTO) {
    if (
      !window.confirm(
        `Excluir ${u.name}? Todas as batidas e sessões serão removidas. Essa ação não pode ser desfeita.`,
      )
    )
      return;
    try {
      await api(`/api/admin/users/${u.id}`, { method: "DELETE" });
      setMsg({ kind: "ok", text: `${u.name} excluído(a).` });
      await refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Erro ao excluir." });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Gestão de usuários
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Crie, edite, ative/desative e redefina senhas. Acesso restrito a administradores.
        </p>
      </div>

      {/* novo usuário */}
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Novo usuário</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="uname">Nome</label>
            <input
              id="uname"
              className="input"
              placeholder="Nome completo"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="uemail">E-mail</label>
            <input
              id="uemail"
              type="email"
              className="input"
              placeholder="email@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="upass">Senha</label>
            <input
              id="upass"
              type="password"
              className="input"
              placeholder="mín. 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="urole">Papel</label>
            <select
              id="urole"
              className="input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="employee">Funcionário</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
        </div>
        {error && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
            {error}
          </p>
        )}
        {msg && (
          <p
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              msg.kind === "ok"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {msg.text}
          </p>
        )}
        <div className="mt-4">
          <button
            className="btn btn-primary"
            disabled={busy || !name.trim() || !email.trim() || password.length < 6}
            onClick={createUser}
          >
            {busy ? "Criando…" : "Criar usuário"}
          </button>
        </div>
      </section>

      {/* busca */}
      <div className="flex items-center gap-3">
        <input
          className="input max-w-xs"
          placeholder="Buscar por nome ou e-mail…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="text-sm text-slate-400">
          {filtered.length} de {users.length} usuário(s)
        </span>
      </div>

      {/* lista */}
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <th className="th">Nome</th>
                <th className="th">E-mail</th>
                <th className="th">Papel</th>
                <th className="th">Status</th>
                <th className="th">Batidas</th>
                <th className="th text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                  <td className="td font-semibold">
                    {u.name}
                    {u.id === adminId && (
                      <span className="ml-1 text-xs text-slate-400">(você)</span>
                    )}
                  </td>
                  <td className="td">{u.email}</td>
                  <td className="td">
                    <span
                      className={`badge ${
                        u.role === "admin"
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {u.role === "admin" ? "Administrador" : "Funcionário"}
                    </span>
                  </td>
                  <td className="td">
                    <span
                      className={`badge ${
                        u.active
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {u.active ? "ativo" : "inativo"}
                    </span>
                  </td>
                  <td className="td">{u.punchesCount ?? "—"}</td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs"
                        onClick={() => setEditing(u)}
                      >
                        Editar
                      </button>
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs"
                        onClick={() => toggleActive(u)}
                        disabled={u.id === adminId}
                      >
                        {u.active ? "Desativar" : "Ativar"}
                      </button>
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs"
                        onClick={() => resetPassword(u)}
                      >
                        Redefinir senha
                      </button>
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                        onClick={() => removeUser(u)}
                        disabled={u.id === adminId}
                      >
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td className="td py-8 text-center text-slate-400" colSpan={6}>
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <EditUserModal
          user={editing}
          adminId={adminId}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setMsg({ kind: "ok", text: "Usuário atualizado com sucesso." });
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function EditUserModal({
  user,
  adminId,
  onClose,
  onSaved,
}: {
  user: UserDTO;
  adminId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isSelf = user.id === adminId;
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    if (name.trim().length < 2) {
      setError("Nome deve ter ao menos 2 caracteres.");
      return;
    }
    if (password.length > 0 && password.length < 6) {
      setError("A nova senha deve ter ao menos 6 caracteres.");
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = { name: name.trim(), role };
      if (password.length > 0) body.password = password;
      await api(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao salvar.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold text-slate-900">Editar usuário</h2>
        <p className="mt-1 text-sm text-slate-500">{user.email}</p>
        <div className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="euname">Nome</label>
            <input
              id="euname"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="eurole">Papel</label>
            <select
              id="eurole"
              className="input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={isSelf}
            >
              <option value="employee">Funcionário</option>
              <option value="admin">Administrador</option>
            </select>
            {isSelf && (
              <p className="mt-1 text-xs text-slate-400">
                Você não pode alterar o próprio papel.
              </p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="eupass">
              Nova senha (deixe em branco para manter)
            </label>
            <input
              id="eupass"
              type="password"
              className="input"
              placeholder="mín. 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar alterações"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
