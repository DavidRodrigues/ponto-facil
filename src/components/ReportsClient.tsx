"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { ReportDTO, UserDTO } from "@/lib/dto";
import { fmtDayLabel, fmtDuration, fmtMonthLabel, fmtTime } from "@/lib/format";
import { monthStrOf } from "@/lib/time";

function StatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warn" | "ok";
}) {
  const cls =
    tone === "warn"
      ? "text-amber-600"
      : tone === "ok"
        ? "text-emerald-600"
        : "text-slate-900";
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-xl font-extrabold ${cls}`}>{value}</p>
    </div>
  );
}

export default function ReportsClient({
  isAdmin,
  users,
  tz,
}: {
  isAdmin: boolean;
  users: UserDTO[];
  tz: string;
}) {
  const [month, setMonth] = useState(monthStrOf(new Date(), tz));
  const [userId, setUserId] = useState("");
  const [report, setReport] = useState<ReportDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ month });
      if (isAdmin && userId) params.set("userId", userId);
      const data = await api<ReportDTO>(`/api/reports?${params.toString()}`);
      setReport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar relatório.");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [month, userId, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Relatórios</h1>
          <p className="mt-1 text-sm text-slate-500">
            Resumo mensal de horas trabalhadas, pausas, faltas e atrasos (entrada após 09h).
          </p>
        </div>
      </div>

      <section className="card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="label" htmlFor="month">
            Mês de referência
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
              <option value="">Eu mesmo</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>
        )}
        {report && (
          <p className="ml-auto text-sm text-slate-500">
            {report.user.name} · <b className="capitalize">{fmtMonthLabel(report.month, tz)}</b>
          </p>
        )}
      </section>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
      {loading && <p className="text-sm text-slate-500">Carregando relatório…</p>}

      {report && !loading && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Dias trabalhados" value={String(report.totals.daysWorked)} tone="ok" />
            <StatCard label="Dias úteis no mês" value={String(report.totals.daysExpected)} />
            <StatCard label="Faltas" value={String(report.totals.daysMissing)} tone={report.totals.daysMissing > 0 ? "warn" : "default"} />
            <StatCard label="Atrasos" value={String(report.totals.lateDays)} tone={report.totals.lateDays > 0 ? "warn" : "default"} />
            <StatCard label="Horas trabalhadas" value={fmtDuration(report.totals.workedMs)} />
            <StatCard label="Pausas" value={fmtDuration(report.totals.breakMs)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
            <StatCard label="Média por dia trabalhado" value={fmtDuration(report.totals.avgWorkedMs)} />
            <StatCard label="Total bruto (entrada→saída)" value={fmtDuration(report.totals.grossMs)} />
          </div>

          {report.days.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500">
              Nenhuma batida neste mês.
            </div>
          ) : (
            <section className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <th className="th">Dia</th>
                      <th className="th">Entrada</th>
                      <th className="th">Saída</th>
                      <th className="th">Trabalhado</th>
                      <th className="th">Pausa</th>
                      <th className="th">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.days.map((d) => (
                      <tr key={d.date}>
                        <td className="td font-semibold capitalize">{fmtDayLabel(d.date, tz)}</td>
                        <td className="td font-mono">{d.entry ? fmtTime(d.entry, tz) : "—"}</td>
                        <td className="td font-mono">{d.exit ? fmtTime(d.exit, tz) : "—"}</td>
                        <td className="td font-semibold">{fmtDuration(d.workedMs)}</td>
                        <td className="td">{fmtDuration(d.breakMs)}</td>
                        <td className="td">
                          {d.late && (
                            <span className="badge mr-1 bg-amber-100 text-amber-700">atraso</span>
                          )}
                          {d.open ? (
                            <span className="badge bg-sky-100 text-sky-700">em aberto</span>
                          ) : d.exit ? (
                            <span className="badge bg-emerald-100 text-emerald-700">concluído</span>
                          ) : (
                            <span className="badge bg-slate-100 text-slate-500">sem saída</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
