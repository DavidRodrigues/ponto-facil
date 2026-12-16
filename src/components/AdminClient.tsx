"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminSectionNav from "@/components/AdminSectionNav";
import { api } from "@/lib/client";
import type { PunchDTO, UserDTO } from "@/lib/dto";
import { fmtDateTime, fmtDayLabel, fmtDuration, fmtTime } from "@/lib/format";
import {
  PUNCH_ICONS,
  PUNCH_LABELS,
  PUNCH_TYPES,
  summarizePunches,
  type PunchType,
} from "@/lib/punches";
import { dateStrOf, monthStrOf, parseLocalInput, toInputValue } from "@/lib/time";

const TYPE_BADGE: Record<PunchType, string> = {
  entry: "bg-emerald-100 text-emerald-700",
  break_start: "bg-amber-100 text-amber-700",
  break_end: "bg-sky-100 text-sky-700",
  exit: "bg-rose-100 text-rose-700",
};

export default function AdminClient({
  initialUsers,
  tz,
}: {
  initialUsers: UserDTO[];
  tz: string;
}) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">
            Administração
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Batidas de ponto
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Consulte os registros da equipe e corrija horários quando necessário,
            sempre com o motivo da alteração.
          </p>
        </div>
        <Link href="/admin/users" className="btn btn-primary w-full sm:w-auto">
          <span aria-hidden="true">👥</span> Gerenciar usuários
        </Link>
      </header>

      <AdminSectionNav active="punches" />
      <PunchesManager users={initialUsers} tz={tz} />
    </div>
  );
}

function PunchesManager({ users, tz }: { users: UserDTO[]; tz: string }) {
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
      const data = await api<{ punches: PunchDTO[] }>(
        `/api/punches?${params.toString()}`,
      );
      setPunches(data.punches);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Erro ao carregar batidas.",
      );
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
    const timeout = window.setTimeout(() => setMsg(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [msg]);

  async function removePunch(punch: PunchDTO) {
    const reason = window.prompt(
      `Excluir a batida "${PUNCH_LABELS[punch.type]}" de ${fmtDateTime(punch.at, tz)}?\nInforme o motivo (obrigatório):`,
    );
    if (!reason?.trim()) return;
    try {
      await api(
        `/api/punches/${punch.id}?reason=${encodeURIComponent(reason.trim())}`,
        { method: "DELETE" },
      );
      setMsg({ kind: "ok", text: "Batida excluída com sucesso." });
      await load();
    } catch (caught) {
      setMsg({
        kind: "err",
        text: caught instanceof Error ? caught.message : "Erro ao excluir.",
      });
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
          <label className="label" htmlFor="from">
            De
          </label>
          <input
            id="from"
            type="date"
            className="input"
            value={from}
            onChange={(event) => event.target.value && setFrom(event.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="to">
            Até
          </label>
          <input
            id="to"
            type="date"
            className="input"
            value={to}
            onChange={(event) => event.target.value && setTo(event.target.value)}
          />
        </div>
        <div className="min-w-52 flex-1 sm:flex-none">
          <label className="label" htmlFor="puser">
            Funcionário
          </label>
          <select
            id="puser"
            className="input"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Todos</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} ({user.email})
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Buscando…" : "Buscar"}
        </button>
      </section>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
      {msg && (
        <p
          className={`rounded-xl px-4 py-3 text-sm font-medium ${
            msg.kind === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {msg.text}
        </p>
      )}

      {loading && punches === null && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Carregando batidas…
        </div>
      )}

      {!loading && punches?.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Nenhuma batida no período selecionado.
        </div>
      )}

      <div className="space-y-4">
        {dayKeys.map((date) => {
          const summary = byDay.get(date);
          const rows = (punches ?? []).filter(
            (punch) => dateStrOf(new Date(punch.at), tz) === date,
          );
          return (
            <section key={date} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                <h2 className="text-sm font-bold capitalize text-slate-800">
                  {fmtDayLabel(date, tz)}
                </h2>
                {summary && (
                  <p className="text-xs font-semibold text-slate-500">
                    Trabalhado:{" "}
                    <b className="text-slate-800">{fmtDuration(summary.workedMs)}</b>{" "}
                    · Pausa:{" "}
                    <b className="text-slate-800">{fmtDuration(summary.breakMs)}</b>
                  </p>
                )}
              </header>
              <ul className="divide-y divide-slate-100">
                {rows.map((punch) => (
                  <li
                    key={punch.id}
                    className="flex flex-wrap items-center gap-2 px-4 py-2.5"
                  >
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {fmtTime(punch.at, tz)}
                    </span>
                    <span className={`badge ${TYPE_BADGE[punch.type]}`}>
                      {PUNCH_ICONS[punch.type]} {PUNCH_LABELS[punch.type]}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {punch.user?.name ?? ""}
                    </span>
                    {punch.edited && (
                      <span
                        className="badge bg-violet-100 text-violet-700"
                        title={`Editado. Motivo: ${punch.editReason ?? "—"}${
                          punch.originalAt
                            ? ` · Original: ${fmtTime(punch.originalAt, tz)}`
                            : ""
                        }`}
                      >
                        editado
                      </span>
                    )}
                    {punch.note && (
                      <span className="text-xs italic text-slate-400">
                        {punch.note}
                      </span>
                    )}
                    <span className="ml-auto flex gap-1">
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs"
                        onClick={() => setEditing(punch)}
                      >
                        Editar
                      </button>
                      <button
                        className="btn btn-ghost px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                        onClick={() => removePunch(punch)}
                      >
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
      let atIso: string;
      try {
        atIso = parseLocalInput(at, tz).toISOString();
      } catch {
        throw new Error("Data/hora inválida.");
      }
      await api(`/api/punches/${punch.id}`, {
        method: "PUT",
        body: JSON.stringify({
          type,
          at: atIso,
          note: note.trim() || null,
          reason: reason.trim(),
        }),
      });
      await onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao salvar.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div className="card w-full max-w-md p-6" onClick={(event) => event.stopPropagation()}>
        <h2 className="text-lg font-extrabold text-slate-900">Editar batida</h2>
        <p className="mt-1 text-sm text-slate-500">
          {punch.user?.name} · originalmente às {fmtDateTime(punch.at, tz)}
        </p>
        <div className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="etype">
              Tipo
            </label>
            <select
              id="etype"
              className="input"
              value={type}
              onChange={(event) => setType(event.target.value as PunchType)}
            >
              {PUNCH_TYPES.map((punchType) => (
                <option key={punchType} value={punchType}>
                  {PUNCH_ICONS[punchType]} {PUNCH_LABELS[punchType]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="eat">
              Horário
            </label>
            <input
              id="eat"
              type="datetime-local"
              className="input"
              value={at}
              onChange={(event) => setAt(event.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="enote">
              Observação
            </label>
            <input
              id="enote"
              className="input"
              value={note}
              maxLength={280}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="ereason">
              Motivo da alteração *
            </label>
            <input
              id="ereason"
              className="input"
              placeholder="Ex.: esqueci de bater a saída"
              value={reason}
              maxLength={280}
              onChange={(event) => setReason(event.target.value)}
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
              {saving ? "Salvando…" : "Salvar alteração"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
