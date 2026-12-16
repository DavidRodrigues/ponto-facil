"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { PunchDTO, UserDTO } from "@/lib/dto";
import { fmtDayLabel, fmtDuration, fmtTime } from "@/lib/format";
import {
  PUNCH_ICONS,
  PUNCH_LABELS,
  summarizePunches,
  type PunchType,
} from "@/lib/punches";
import { dateStrOf, daysInMonth, monthStrOf } from "@/lib/time";

const TYPE_BADGE: Record<PunchType, string> = {
  entry: "bg-emerald-100 text-emerald-700",
  break_start: "bg-amber-100 text-amber-700",
  break_end: "bg-sky-100 text-sky-700",
  exit: "bg-rose-100 text-rose-700",
};

export default function HistoryClient({
  isAdmin,
  users,
  tz,
}: {
  isAdmin: boolean;
  users: UserDTO[];
  tz: string;
}) {
  const today = useMemo(() => dateStrOf(new Date(), tz), [tz]);
  const [mode, setMode] = useState<"day" | "month">("month");
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(monthStrOf(new Date(), tz));
  const [userId, setUserId] = useState("");
  const [punches, setPunches] = useState<PunchDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let from: string;
      let to: string;
      if (mode === "day") {
        from = day;
        to = day;
      } else {
        const [y, m] = month.split("-").map(Number);
        from = `${month}-01`;
        to = `${month}-${String(daysInMonth(y, m)).padStart(2, "0")}`;
      }
      const params = new URLSearchParams({ from, to });
      if (isAdmin && userId) params.set("userId", userId);
      const data = await api<{ punches: PunchDTO[] }>(
        `/api/punches?${params.toString()}`,
      );
      setPunches(data.punches);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar histórico.");
      setPunches(null);
    } finally {
      setLoading(false);
    }
  }, [mode, day, month, userId, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    if (!punches) return new Map();
    return summarizePunches(punches, new Date(), tz);
  }, [punches, tz]);

  const dayKeys = useMemo(() => {
    if (!punches) return [];
    return [...byDay.keys()].sort((a, b) => (a < b ? 1 : -1));
  }, [byDay, punches]);

  const punchesOfDay = (date: string) =>
    (punches ?? []).filter((p) => dateStrOf(new Date(p.at), tz) === date);

  const totalWorked = [...byDay.values()].reduce((s, d) => s + d.workedMs, 0);
  const totalBreak = [...byDay.values()].reduce((s, d) => s + d.breakMs, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Histórico de batidas
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consulte por dia ou por mês{isAdmin ? " e escolha o funcionário" : ""}.
          </p>
        </div>
        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1">
          {(["day", "month"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                mode === m ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {m === "day" ? "Por dia" : "Por mês"}
            </button>
          ))}
        </div>
      </div>

      <section className="card flex flex-wrap items-end gap-4 p-4">
        {mode === "day" ? (
          <div>
            <label className="label" htmlFor="day">
              Dia
            </label>
            <input
              id="day"
              type="date"
              className="input"
              value={day}
              max={today}
              onChange={(e) => e.target.value && setDay(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="month">
              Mês
            </label>
            <input
              id="month"
              type="month"
              className="input"
              value={month}
              max={monthStrOf(new Date(), tz)}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </div>
        )}
        {isAdmin && (
          <div className="min-w-52 flex-1 sm:flex-none">
            <label className="label" htmlFor="user">
              Funcionário
            </label>
            <select
              id="user"
              className="input"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            >
              <option value="">Todos</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>
        )}
        {punches && (
          <div className="ml-auto flex gap-4 text-sm">
            <span className="text-slate-500">
              Trabalhado: <b className="text-slate-900">{fmtDuration(totalWorked)}</b>
            </span>
            <span className="text-slate-500">
              Pausas: <b className="text-slate-900">{fmtDuration(totalBreak)}</b>
            </span>
          </div>
        )}
      </section>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}

      {loading && <p className="text-sm text-slate-500">Carregando…</p>}

      {!loading && punches && dayKeys.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          Nenhuma batida encontrada neste período.
        </div>
      )}

      <div className="space-y-4">
        {dayKeys.map((date) => {
          const summary = byDay.get(date);
          const rows = punchesOfDay(date);
          return (
            <section key={date} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                <h2 className="text-sm font-bold capitalize text-slate-800">
                  {fmtDayLabel(date, tz)}
                </h2>
                {summary && (
                  <div className="flex gap-3 text-xs font-semibold text-slate-500">
                    <span>
                      Trabalhado: <b className="text-slate-800">{fmtDuration(summary.workedMs)}</b>
                    </span>
                    <span>
                      Pausa: <b className="text-slate-800">{fmtDuration(summary.breakMs)}</b>
                    </span>
                    {summary.open && (
                      <span className="badge bg-amber-100 text-amber-700">em aberto</span>
                    )}
                  </div>
                )}
              </header>
              <ul className="divide-y divide-slate-100">
                {rows.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {fmtTime(p.at, tz)}
                    </span>
                    <span className={`badge ${TYPE_BADGE[p.type]}`}>
                      {PUNCH_ICONS[p.type]} {PUNCH_LABELS[p.type]}
                    </span>
                    {isAdmin && p.user && (
                      <span className="text-xs font-semibold text-slate-500">{p.user.name}</span>
                    )}
                    {p.edited && (
                      <span
                        className="badge bg-violet-100 text-violet-700"
                        title={`Editado pelo administrador. Motivo: ${p.editReason ?? "—"}${
                          p.originalAt
                            ? ` Horário original: ${fmtTime(p.originalAt, tz)}`
                            : ""
                        }`}
                      >
                        editado
                      </span>
                    )}
                    {p.note && (
                      <span className="text-xs italic text-slate-400">{p.note}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
