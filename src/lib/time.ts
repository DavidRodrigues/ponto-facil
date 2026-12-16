// Utilitários de data/hora com fuso horário fixo da aplicação (pure, seguro
// para uso no cliente e no servidor).

export const DEFAULT_TZ = "America/Sao_Paulo";
export const APP_TZ = process.env.APP_TZ || DEFAULT_TZ;

export interface TzParts {
  y: string;
  mo: string;
  d: string;
  h: string;
  mi: string;
  s: string;
}

export function tzParts(date: Date, tz: string = APP_TZ): TzParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    h: get("hour"),
    mi: get("minute"),
    s: get("second"),
  };
}

function tzOffsetMs(date: Date, tz: string): number {
  const p = tzParts(date, tz);
  return Date.UTC(+p.y, +p.mo - 1, +p.d, +p.h, +p.mi, +p.s) - date.getTime();
}

/** Converte um horário "de parede" do fuso `tz` para um instante UTC. */
export function zonedTimeToUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  tz: string = APP_TZ,
): Date {
  const naive = Date.UTC(y, mo - 1, d, h, mi, s);
  let utc = naive - tzOffsetMs(new Date(naive), tz);
  utc = naive - tzOffsetMs(new Date(utc), tz); // segunda passada (borda de DST)
  return new Date(utc);
}

/** "AAAA-MM-DD" no fuso informado. */
export function dateStrOf(date: Date, tz: string = APP_TZ): string {
  const p = tzParts(date, tz);
  return `${p.y}-${p.mo}-${p.d}`;
}

/** "AAAA-MM" no fuso informado. */
export function monthStrOf(date: Date, tz: string = APP_TZ): string {
  const p = tzParts(date, tz);
  return `${p.y}-${p.mo}`;
}

/** Interpreta "AAAA-MM-DD" como início do dia no fuso informado. */
export function parseLocalDate(str: string, tz: string = APP_TZ): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!m) throw new Error(`Data inválida: ${str}`);
  return zonedTimeToUtc(+m[1], +m[2], +m[3], 0, 0, 0, tz);
}

/** Interpreta o valor de um input datetime-local ("AAAA-MM-DDTHH:mm") no fuso informado. */
export function parseLocalInput(str: string, tz: string = APP_TZ): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    str.trim(),
  );
  if (!m) throw new Error(`Data/hora inválida: ${str}`);
  return zonedTimeToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), tz);
}

/** Valor pronto para input datetime-local, no fuso informado. */
export function toInputValue(date: Date, tz: string = APP_TZ): string {
  const p = tzParts(date, tz);
  return `${p.y}-${p.mo}-${p.d}T${p.h}:${p.mi}`;
}

export function startOfDay(date: Date, tz: string = APP_TZ): Date {
  const p = tzParts(date, tz);
  return zonedTimeToUtc(+p.y, +p.mo, +p.d, 0, 0, 0, tz);
}

export function endOfDay(date: Date, tz: string = APP_TZ): Date {
  return new Date(startOfDay(date, tz).getTime() + 24 * 3600 * 1000 - 1);
}

export function addDays(date: Date, days: number, tz: string = APP_TZ): Date {
  const p = tzParts(date, tz);
  return zonedTimeToUtc(+p.y, +p.mo, +p.d + days, +p.h, +p.mi, +p.s, tz);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Limites (UTC) do mês "AAAA-MM" no fuso informado. */
export function monthRange(
  month: string,
  tz: string = APP_TZ,
): { start: Date; end: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
  if (!m) throw new Error(`Mês inválido: ${month}`);
  const y = +m[1];
  const mo = +m[2];
  if (mo < 1 || mo > 12) throw new Error(`Mês inválido: ${month}`);
  const start = zonedTimeToUtc(y, mo, 1, 0, 0, 0, tz);
  const end = new Date(
    zonedTimeToUtc(y, mo, daysInMonth(y, mo), 23, 59, 59, tz).getTime() + 999,
  );
  return { start, end };
}

/** Quantidade de dias úteis (seg–sex) do mês até `now`. */
export function weekdaysUpTo(
  month: string,
  now: Date,
  tz: string = APP_TZ,
): number {
  const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
  if (!m) return 0;
  const y = +m[1];
  const mo = +m[2];
  const limit = dateStrOf(now, tz);
  let count = 0;
  for (let d = 1; d <= daysInMonth(y, mo); d++) {
    const ds = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (ds > limit) break;
    const p = tzParts(parseLocalDate(ds, tz), tz);
    const dow = new Date(Date.UTC(+p.y, +p.mo - 1, +p.d)).getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}
