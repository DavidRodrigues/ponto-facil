import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { punches, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import type { ReportDTO, ReportDay } from "@/lib/dto";
import { toUserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { summarizePunches } from "@/lib/punches";
import { APP_TZ, monthRange, monthStrOf, weekdaysUpTo } from "@/lib/time";

// GET /api/reports?month=AAAA-MM[&userId=...] — relatório mensal do usuário
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const requestedUser = url.searchParams.get("userId");

    let target = await db.query.users.findFirst({ where: eq(users.id, user.id) });
    if (requestedUser) {
      if (user.role !== "admin") {
        throw new HttpError(403, "Apenas administradores podem ver relatórios de outros usuários.");
      }
      target = await db.query.users.findFirst({ where: eq(users.id, requestedUser) });
      if (!target) throw new HttpError(404, "Usuário não encontrado.");
    }
    if (!target) throw new HttpError(404, "Usuário não encontrado.");

    const monthParam = url.searchParams.get("month") || monthStrOf(new Date(), APP_TZ);
    if (!/^\d{4}-\d{2}$/.test(monthParam)) {
      throw new HttpError(400, "Mês inválido. Use o formato AAAA-MM.");
    }
    const { start, end } = monthRange(monthParam, APP_TZ);

    const rows = await db
      .select()
      .from(punches)
      .where(and(eq(punches.userId, target.id), gte(punches.at, start), lte(punches.at, end)))
      .orderBy(asc(punches.at));

    const now = new Date();
    const byDay = summarizePunches(rows, now, APP_TZ);
    const days: ReportDay[] = [...byDay.values()]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((d) => ({
        date: d.date,
        entry: d.entry ? d.entry.toISOString() : null,
        exit: d.exit ? d.exit.toISOString() : null,
        workedMs: d.workedMs,
        breakMs: d.breakMs,
        grossMs: d.grossMs,
        open: d.open,
        count: d.count,
        late: d.late,
      }));

    const workedMs = days.reduce((s, d) => s + d.workedMs, 0);
    const breakMs = days.reduce((s, d) => s + d.breakMs, 0);
    const grossMs = days.reduce((s, d) => s + d.grossMs, 0);
    const daysWorked = days.filter((d) => d.entry !== null).length;
    const daysExpected = weekdaysUpTo(monthParam, now, APP_TZ);
    const lateDays = days.filter((d) => d.late).length;

    const report: ReportDTO = {
      month: monthParam,
      tz: APP_TZ,
      user: toUserDTO(target),
      days,
      totals: {
        workedMs,
        breakMs,
        grossMs,
        daysWorked,
        daysExpected,
        daysMissing: Math.max(0, daysExpected - daysWorked),
        lateDays,
        avgWorkedMs: daysWorked > 0 ? Math.round(workedMs / daysWorked) : 0,
      },
    };
    return json(report);
  } catch (e) {
    return handleError(e);
  }
}
