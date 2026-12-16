"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { PunchDTO, UserDTO } from "@/lib/dto";
import { fmtDateTime, fmtDuration, fmtTime } from "@/lib/format";
import {
  PUNCH_ICONS,
  PUNCH_LABELS,
  PUNCH_TYPES,
  summarizePunches,
  type PunchType,
} from "@/lib/punches";
import { dateStrOf, daysInMonth, monthStrOf, parseLocalInput, toInputValue } from "@/lib/time";

const TYPE_BADGE: Record<PunchType, string> = {
  entry: "bg-emerald-100 text-emerald-700",
  break_start: "bg-amber-100 text-amber-700",
  break_end: "bg-sky-100 text-sky-700",
  exit: "bg-rose-100 text-rose-700",
};

type Tab = "punches" | "users";

export default function AdminClient({
  adminId,
  initialUsers,
  tz,
}: {
  adminId: string;
  initialUsers: UserDTO[];
  tz: string;
}) {
  const [tab, setTab] = useState<Tab>("punches");
  const [users, setUsers] = useState<UserDTO[]>(initialUsers);

  const refreshUsers = useCallback(async () => {
    const data = await api<{ users: UserDTO[] }>("/api/admin/users");
    setUsers(data.users);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Administração
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Gerencie funcionários e edite batidas de ponto (com motivo obrigatório).
          </p>
        </div>
        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              ["punches", "Batidas"],
              ["users", "Usuários"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === t ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "punches" ? (
        <PunchesTab users={users} tz={tz} />
      ) : (
        <UsersTab
          users={users}
          adminId={adminId}
          onChanged={refreshUsers}
        />
      )}
    </div>
  );
}

/* ------------------------------ ABA BATIDAS ------------------------------ */

function PunchesTab({ users, tz }: { users: UserDTO[]; tz: string }) {
  const thisMonth = monthStrOf(new Date(), tz);
  const [from, setFrom] = useState(`${thisMonth}-01`);
  const [to, setTo] = useState(dateStrOf(new Date(), tz));
  const [userId, setUserId] = useState("");
  const [punches, setPunches] = useState<PunchDTO[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [editing, setEditing] = useState<PunchDTO | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ from, to });
      if (userId) params.set("userId", userId);
      const data = await api<{ punches: PunchDTO[] }>(`/api/punches?${params.toString()}`);
      setPunches(data.punches);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar batidas.");
      setPunches(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, userId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  async function removePunch(p: PunchDTO) {
    const reason = window.prompt(
      `Excluir a batida "${PUNCH_LABELS[p.type]}" de ${fmtDateTime(p.at, tz)}?\nInforme o motivo (obrigatório):`,
    );
    if (!reason || !reason.trim()) return;
    try {
      await api(`/api/punches/${p.id}?reason=${encodeURIComponent(reason.trim())}`, {
        method: "DELETE",
      });
      setMsg({ kind: "ok", text: "Batida excluída com sucesso." });
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Erro ao excluir." });
    }
  }

  const byDay = useMemo(() => {
    if (!punches) return new Map();
    return summarizePunches(punches, new Date(), tz);
  }, [punches, tz]);
  const dayKeys = useMemo(
    () => [...byDay.keys()].sort((a, b) => (a < b ? 1 : -1)),
    [byDay],
  );

  return (
    <div className="space-y-4">
      <section className="card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="label" htmlFor="from">De</label>
          <input id="from" type="date" className="input" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="to">Até</label>
          <input id="to" type="date" className="input" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </div>
        <div className="min-w-52 flex-1 sm:flex-none">
          <label className="label" htmlFor="puser">Funcionário</label>
          <select id="puser" className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Todos</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
            ))}
          </select>
        </div>
        <button className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Buscando…" : "Buscar"}
        </button>
      </section>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>
      )}
      {msg && (
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${msg.kind === "ok" ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : "border border-rose-200 bg-rose-50 text-rose-700"}`}>
          {msg.text}
        </p>
      )}

      {!loading && punches && punches.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Nenhuma batida no período selecionado.
        </div>
      )}

      <div className="space-y-4">
        {dayKeys.map((date) => {
          const summary = byDay.get(date);
          const rows = (punches ?? []).filter((p) => dateStrOf(new Date(p.at), tz) === date);
          return (
            <section key={date} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                <h2 className="text-sm font-bold capitalize text-slate-800">
                  {new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date(`${date}T12:00:00Z`))}
                </h2>
                {summary && (
                  <p className="text-xs font-semibold text-slate-500">
                    Trabalhado: <b className="text-slate-800">{fmtDuration(summary.workedMs)}</b> · Pausa:{" "}
                    <b className="text-slate-800">{fmtDuration(summary.breakMs)}</b>
                  </p>
                )}
              </header>
              <ul className="divide-y divide-slate-100">
                {rows.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <span className="font-mono text-sm font-bold text-slate-900">{fmtTime(p.at, tz)}</span>
                    <span className={`badge ${TYPE_BADGE[p.type]}`}>{PUNCH_ICONS[p.type]} {PUNCH_LABELS[p.type]}</span>
                    <span className="text-xs font-semibold text-slate-500">{p.user?.name ?? ""}</span>
                    {p.edited && (
                      <span className="badge bg-violet-100 text-violet-700"
                        title={`Editado. Motivo: ${p.editReason ?? "—"}${p.originalAt ? ` · Original: ${fmtTime(p.originalAt, tz)}` : ""}`}>
                        editado
                      </span>
                    )}
                    {p.note && <span className="text-xs italic text-slate-400">{p.note}</span>}
                    <span className="ml-auto flex gap-1">
                      <button className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setEditing(p)}>
                        Editar
                      </button>
                      <button className="btn btn-ghost px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50" onClick={() => removePunch(p)}>
                        Excluir
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {editing && (
        <EditPunchModal
          punch={editing}
          tz={tz}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setMsg({ kind: "ok", text: "Batida atualizada com sucesso." });
            await load();
          }}
        />
      )}
    </div>
  );
}

function EditPunchModal({
  punch,
  tz,
  onClose,
  onSaved,
}: {
  punch: PunchDTO;
  tz: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [type, setType] = useState<PunchType>(punch.type);
  const [at, setAt] = useState(toInputValue(new Date(punch.at), tz));
  const [note, setNote] = useState(punch.note ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    if (!reason.trim()) {
      setError("O motivo da alteração é obrigatório.");
      return;
    }
    setSaving(true);
    try {
      let atIso: string | undefined;
      try {
        atIso = parseLocalInput(at, tz).toISOString();
      } catch {
        throw new Error("Data/hora inválida.");
      }
      await api(`/api/punches/${punch.id}`, {
        method: "PUT",
        body: JSON.stringify({ type, at: atIso, note: note.trim() || null, reason: reason.trim() }),
      });
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao salvar.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold text-slate-900">Editar batida</h2>
        <p className="mt-1 text-sm text-slate-500">
          {punch.user?.name} · originalmente às {fmtDateTime(punch.at, tz)}
        </p>
        <div className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="etype">Tipo</label>
            <select id="etype" className="input" value={type} onChange={(e) => setType(e.target.value as PunchType)}>
              {PUNCH_TYPES.map((t) => (
                <option key={t} value={t}>{PUNCH_ICONS[t]} {PUNCH_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="eat">Horário</label>
            <input id="eat" type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="enote">Observação</label>
            <input id="enote" className="input" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="ereason">Motivo da alteração *</label>
            <input id="ereason" className="input" placeholder="Ex.: esqueci de bater a saída" value={reason} maxLength={280} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">{error}</p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar alteração"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ ABA USUÁRIOS ------------------------------ */

function UsersTab({
  users,
  adminId,
  onChanged,
}: {
  users: UserDTO[];
  adminId: string;
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("employee");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  async function createUser() {
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      await api("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
      setName(""); setEmail(""); setPassword(""); setRole("employee");
      setMsg({ kind: "ok", text: "Usuário criado com sucesso." });
      await onChanged();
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
      setMsg({ kind: "ok", text: `${u.name} ${u.active ? "desativado(a)" : "ativado(a)"}.` });
      await onChanged();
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
    if (!window.confirm(`Excluir ${u.name}? Todas as batidas e sessões serão removidas. Essa ação não pode ser desfeita.`)) return;
    try {
      await api(`/api/admin/users/${u.id}`, { method: "DELETE" });
      setMsg({ kind: "ok", text: `${u.name} excluído(a).` });
      await onChanged();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Erro ao excluir." });
    }
  }

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Novo usuário</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="uname">Nome</label>
            <input id="uname" className="input" placeholder="Nome completo" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="uemail">E-mail</label>
            <input id="uemail" type="email" className="input" placeholder="email@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="upass">Senha</label>
            <input id="upass" type="password" className="input" placeholder="mín. 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="urole">Papel</label>
            <select id="urole" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="employee">Funcionário</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
        </div>
        {error && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">{error}</p>
        )}
        {msg && (
          <p className={`mt-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${msg.kind === "ok" ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : "border border-rose-200 bg-rose-50 text-rose-700"}`}>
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

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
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
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="td font-semibold">{u.name}{u.id === adminId && <span className="ml-1 text-xs text-slate-400">(você)</span>}</td>
                  <td className="td">{u.email}</td>
                  <td className="td">
                    <span className={`badge ${u.role === "admin" ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>
                      {u.role === "admin" ? "Administrador" : "Funcionário"}
                    </span>
                  </td>
                  <td className="td">
                    <span className={`badge ${u.active ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                      {u.active ? "ativo" : "inativo"}
                    </span>
                  </td>
                  <td className="td">{u.punchesCount ?? 0}</td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      <button className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => toggleActive(u)} disabled={u.id === adminId}>
                        {u.active ? "Desativar" : "Ativar"}
                      </button>
                      <button className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => resetPassword(u)}>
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
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
