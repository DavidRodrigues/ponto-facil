import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { punches } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import type { StatusDTO } from "@/lib/dto";
import { toPunchDTO } from "@/lib/dto";
import { handleError, json } from "@/lib/http";
import { nextAllowed, summarizePunches, type PunchType } from "@/lib/punches";
import { APP_TZ, dateStrOf, endOfDay, startOfDay } from "@/lib/time";

// GET /api/punches/status — estado atual e batidas de hoje do usuário logado
export async function GET() {
  try {
    const user = await requireUser();
    const now = new Date();
    const start = startOfDay(now, APP_TZ);
    const end = endOfDay(now, APP_TZ);

    const rows = await db
      .select()
      .from(punches)
      .where(
        and(eq(punches.userId, user.id), gte(punches.at, start), lte(punches.at, end)),
      )
      .orderBy(asc(punches.at));

    const last = rows.length > 0 ? rows[rows.length - 1] : null;
    const status: StatusDTO["status"] =
      !last || last.type === "exit"
        ? "off"
        : last.type === "break_start"
          ? "on_break"
          : "working";

    const byDay = summarizePunches(rows, now, APP_TZ);
    const today = byDay.get(dateStrOf(now, APP_TZ));

    const result: StatusDTO = {
      date: dateStrOf(now, APP_TZ),
      tz: APP_TZ,
      status,
      nextAllowed: nextAllowed((last?.type ?? null) as PunchType | null),
      punches: rows.map((p) => toPunchDTO(p, user)),
      workedMs: today?.workedMs ?? 0,
      breakMs: today?.breakMs ?? 0,
    };
    return json(result);
  } catch (e) {
    return handleError(e);
  }
}
