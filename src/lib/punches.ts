// Regras de negócio das batidas de ponto (pure — usado no servidor e no cliente).
import { dateStrOf, tzParts } from "./time";

export const PUNCH_TYPES = [
  "entry",
  "break_start",
  "break_end",
  "exit",
] as const;
export type PunchType = (typeof PUNCH_TYPES)[number];

export const PUNCH_LABELS: Record<PunchType, string> = {
  entry: "Entrada",
  break_start: "Início da pausa",
  break_end: "Fim da pausa",
  exit: "Saída",
};

export const PUNCH_ICONS: Record<PunchType, string> = {
  entry: "🟢",
  break_start: "☕",
  break_end: "▶️",
  exit: "🔴",
};

/** Tipos de batida permitidos após o último tipo registrado. */
export function nextAllowed(last: PunchType | null): PunchType[] {
  if (!last) return ["entry"];
  switch (last) {
    case "entry":
      return ["break_start", "exit"];
    case "break_start":
      return ["break_end"];
    case "break_end":
      return ["break_start", "exit"];
    case "exit":
      return ["entry"];
  }
}

/** Valida uma sequência completa de batidas (ordenada no tempo). Retorna erro em pt-BR ou null. */
export function validateSequence(types: PunchType[]): string | null {
  let last: PunchType | null = null;
  for (const t of types) {
    if (!nextAllowed(last).includes(t)) {
      return `Sequência inválida: "${PUNCH_LABELS[t]}" não pode ser registrada após ${
        last ? `"${PUNCH_LABELS[last]}"` : "nenhuma batida"
      }.`;
    }
    last = t;
  }
  return null;
}

export interface PunchLike {
  at: Date | string;
  type: PunchType;
}

export interface DaySummary {
  date: string; // AAAA-MM-DD no fuso da aplicação
  entry: Date | null;
  exit: Date | null;
  workedMs: number; // tempo líquido trabalhado (entrada→saída menos pausas)
  breakMs: number; // tempo total de pausas
  grossMs: number; // entrada→saída (bruto)
  open: boolean; // dia ainda em aberto (sem saída registrada)
  count: number; // nº de batidas no dia
  entryMinutes: number | null; // minutos desde a meia-noite da 1ª entrada
  late: boolean; // entrada após 09:00
}

export const EXPECTED_START_MINUTES = 9 * 60; // 09:00

/** Agrupa batidas por dia (no fuso informado) e calcula totais por dia. */
export function summarizePunches<T extends PunchLike>(
  punches: T[],
  now: Date,
  tz: string,
): Map<string, DaySummary> {
  const sorted = [...punches].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
  const map = new Map<string, DaySummary>();

  let dayKey: string | null = null;
  let entryAt: Date | null = null;
  let breakAt: Date | null = null;
  let breakMs = 0; // total de pausas do dia (não é resetado na saída)
  let openBreakMs = 0; // pausas do trecho atualmente aberto
  let workedMs = 0;
  let grossMs = 0;
  let firstEntry: Date | null = null;
  let lastExit: Date | null = null;
  let entryMinutes: number | null = null;
  let count = 0;

  const flush = () => {
    if (!dayKey) return;
    map.set(dayKey, {
      date: dayKey,
      entry: firstEntry,
      exit: lastExit,
      workedMs,
      breakMs,
      grossMs,
      open: entryAt !== null,
      count,
      entryMinutes,
      late:
        entryMinutes !== null && entryMinutes > EXPECTED_START_MINUTES,
    });
  };

  for (const p of sorted) {
    const at = new Date(p.at);
    const key = dateStrOf(at, tz);
    if (key !== dayKey) {
      flush();
      dayKey = key;
      entryAt = null;
      breakAt = null;
      breakMs = 0;
      workedMs = 0;
      grossMs = 0;
      firstEntry = null;
      lastExit = null;
      entryMinutes = null;
      count = 0;
    }
    count++;
    switch (p.type) {
      case "entry":
        if (entryAt === null) {
          entryAt = at;
          firstEntry = firstEntry ?? at;
          const parts = tzParts(at, tz);
          entryMinutes = +parts.h * 60 + +parts.mi;
        }
        break;
      case "break_start":
        if (entryAt && breakAt === null) breakAt = at;
        break;
      case "break_end":
        if (breakAt) {
          const seg = at.getTime() - breakAt.getTime();
          breakMs += seg;
          openBreakMs += seg;
          breakAt = null;
        }
        break;
      case "exit":
        if (entryAt) {
          grossMs += at.getTime() - entryAt.getTime();
          workedMs += at.getTime() - entryAt.getTime() - openBreakMs;
          lastExit = at;
          entryAt = null;
          openBreakMs = 0;
        }
        break;
    }
  }
  // dia ainda aberto: conta até "agora"
  if (dayKey && entryAt) {
    if (breakAt) breakMs += now.getTime() - breakAt.getTime();
    grossMs += now.getTime() - entryAt.getTime();
    workedMs += now.getTime() - entryAt.getTime() - breakMs;
  }
  flush();
  return map;
}
