"use client";

import { useCallback, useEffect, useState } from "react";
import type { AuthUser } from "@/lib/auth";
import { api } from "@/lib/client";
import type { PunchDTO, StatusDTO } from "@/lib/dto";
import { fmtClock, fmtDuration, fmtTime } from "@/lib/format";
import {
  PUNCH_ICONS,
  PUNCH_LABELS,
  PUNCH_TYPES,
  type PunchType,
} from "@/lib/punches";

const STATUS_META: Record<StatusDTO["status"], { label: string; cls: string }> = {
  off: { label: "Fora do expediente", cls: "bg-slate-100 text-slate-600" },
  working: { label: "Trabalhando", cls: "bg-emerald-100 text-emerald-700" },
  on_break: { label: "Em pausa", cls: "bg-amber-100 text-amber-700" },
};

const PRIMARY_ACTION: Record<StatusDTO["status"], PunchType> = {
  off: "entry",
  working: "exit",
  on_break: "break_end",
};

const TYPE_BADGE: Record<PunchType, string> = {
  entry: "bg-emerald-100 text-emerald-700",
  break_start: "bg-amber-100 text-amber-700",
  break_end: "bg-sky-100 text-sky-700",
  exit: "bg-rose-100 text-rose-700",
};

export default function HomeClient({ user, tz }: { user: AuthUser; tz: string }) {
  const [now, setNow] = useState<Date | null>(null);
  const [status, setStatus] = useState<StatusDTO | null>(null);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const refresh = useCallback(async () => {
    const s = await api<StatusDTO>("/api/punches/status");
    setStatus(s);
    setFetchedAt(new Date());
  }, []);

  useEffect(() => {
    refresh().catch((e) => setMsg({ kind: "err", text: e.message }));
  }, [refresh]);

  useEffect(() => {
    const t = setInterval(() => refresh().catch(() => {}), 30000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  async function punch(type: PunchType) {
    setLoading(true);
    setMsg(null);
    try {
      await api<{ punch: PunchDTO }>("/api/punches", {
        method: "POST",
        body: JSON.stringify({ type, note: note.trim() || undefined }),
      });
      setNote("");
      setMsg({
        kind: "ok",
        text: `${PUNCH_LABELS[type]} registrada às ${fmtTime(new Date(), tz)}.`,
      });
      await refresh();
    } catch (e) {
      setMsg({
        kind: "err",
        text: e instanceof Error ? e.message : "Não foi possível registrar a batida.",
      });
    } finally {
      setLoading(false);
    }
  }

  // horas de hoje "vivas": soma o tempo decorrido desde o último fetch
  const elapsed =
    now && fetchedAt && status?.status === "working"
      ? now.getTime() - fetchedAt.getTime()
      : 0;
  const elapsedBreak =
    now && fetchedAt && status?.status === "on_break"
      ? now.getTime() - fetchedAt.getTime()
      : 0;
  const workedMs = (status?.workedMs ?? 0) + elapsed;
  const breakMs = (status?.breakMs ?? 0) + elapsedBreak;

  const todayLabel = now
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: tz,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(now)
    : "";

  return (
    <div className="space-y-6">
      {/* relógio + status */}
      <section className="card overflow-hidden">
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 px-6 py-8 text-center text-white">
          <p className="text-sm font-medium capitalize text-indigo-100">{todayLabel}</p>
          <p className="mt-2 font-mono text-6xl font-bold tracking-tight sm:text-7xl">
            {now ? fmtClock(now, tz) : "--:--:--"}
          </p>
          {status && (
            <span
              className={`badge mt-4 bg-white/15 text-white ${""}`}
            >
              ● {STATUS_META[status.status].label}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100">
          <div className="p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Trabalhado hoje
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{fmtDuration(workedMs)}</p>
          </div>
          <div className="p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Pausa hoje
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{fmtDuration(breakMs)}</p>
          </div>
        </div>
      </section>

      {/* botões de batida */}
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Registrar ponto</h2>
        <p className="mt-1 text-sm text-slate-500">
          Olá, {user.name.split(" ")[0]}! Toque no botão correspondente à sua situação agora.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {PUNCH_TYPES.map((type) => {
            const allowed = status?.nextAllowed.includes(type) ?? false;
            const primary = status ? PRIMARY_ACTION[status.status] === type : false;
            return (
              <button
                key={type}
                onClick={() => punch(type)}
                disabled={!allowed || loading}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-3 py-5 text-center transition ${
                  primary
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-md hover:bg-indigo-500"
                    : allowed
                      ? "border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50"
                      : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                }`}
              >
                <span className="text-2xl">{PUNCH_ICONS[type]}</span>
                <span className="text-sm font-bold">{PUNCH_LABELS[type]}</span>
                <span className={`text-[11px] ${primary ? "text-indigo-100" : "text-slate-400"}`}>
                  {allowed ? "tocar para registrar" : "indisponível agora"}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4">
          <label className="label" htmlFor="note">
            Observação (opcional)
          </label>
          <input
            id="note"
            className="input"
            placeholder="Ex.: esqueci de bater, home office…"
            maxLength={280}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </section>

      {/* batidas de hoje */}
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Batidas de hoje</h2>
        {!status || status.punches.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhuma batida registrada hoje ainda.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {[...status.punches].reverse().map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {fmtTime(p.at, tz)}
                </span>
                <span className={`badge ${TYPE_BADGE[p.type]}`}>
                  {PUNCH_ICONS[p.type]} {PUNCH_LABELS[p.type]}
                </span>
                {p.edited && (
                  <span
                    className="badge bg-violet-100 text-violet-700"
                    title={`Editado pelo administrador. Motivo: ${p.editReason ?? "—"}${
                      p.originalAt ? ` Horário original: ${fmtTime(p.originalAt, tz)}` : ""
                    }`}
                  >
                    editado
                  </span>
                )}
                {p.note && <span className="ml-auto text-xs italic text-slate-400">{p.note}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* toast */}
      {msg && (
        <div
          className={`fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg sm:bottom-6 ${
            msg.kind === "ok"
              ? "bg-emerald-600 text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          {msg.text}
        </div>
      )}
    </div>
  );
}
