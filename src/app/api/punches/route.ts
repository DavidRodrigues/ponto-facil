import { and, asc, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { punches, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { toPunchDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import {
  nextAllowed,
  PUNCH_LABELS,
  PUNCH_TYPES,
  type PunchType,
} from "@/lib/punches";
import {
  APP_TZ,
  endOfDay,
  monthRange,
  monthStrOf,
  parseLocalDate,
} from "@/lib/time";

const MAX_RANGE_MS = 62 * 24 * 3600 * 1000; // 62 dias
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutos
const MAX_BACKDAYS = 31;

// GET /api/punches?from=AAAA-MM-DD&to=AAAA-MM-DD[&userId=...]  (padrão: mês corrente)
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const requestedUser = url.searchParams.get("userId");

    let userId: string | null = user.id;
    if (requestedUser) {
      if (user.role !== "admin") {
        throw new HttpError(
          403,
          "Apenas administradores podem consultar batidas de outros usuários.",
        );
      }
      userId = requestedUser;
    }

    const now = new Date();
    const { start: monthStart, end: monthEnd } = monthRange(
      monthStrOf(now, APP_TZ),
      APP_TZ,
    );
    let fromDate = from ? parseLocalDate(from, APP_TZ) : monthStart;
    let toDate = to ? endOfDay(parseLocalDate(to, APP_TZ)) : monthEnd;
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      throw new HttpError(400, "Datas inválidas. Use o formato AAAA-MM-DD.");
    }
    if (fromDate.getTime() > toDate.getTime()) {
      throw new HttpError(400, "Período inválido: data inicial após a data final.");
    }
    if (toDate.getTime() - fromDate.getTime() > MAX_RANGE_MS) {
      throw new HttpError(400, "Período muito longo (máximo de 62 dias).");
    }

    const conds: SQL[] = [
      gte(punches.at, fromDate),
      lte(punches.at, toDate),
    ];
    if (userId) conds.push(eq(punches.userId, userId));

    const rows = await db
      .select({ punch: punches, user: users })
      .from(punches)
      .innerJoin(users, eq(punches.userId, users.id))
      .where(and(...conds))
      .orderBy(asc(punches.at))
      .limit(3000);

    return json({
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      punches: rows.map((r) => toPunchDTO(r.punch, r.user)),
    });
  } catch (e) {
    return handleError(e);
  }
}

// POST /api/punches  { type, at?, note? }
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => null);
    const type = body?.type as PunchType;
    if (!PUNCH_TYPES.includes(type)) {
      throw new HttpError(
        400,
        `Tipo de batida inválido. Use um de: ${PUNCH_TYPES.join(", ")}.`,
      );
    }

    let at: Date;
    if (body?.at) {
      at = new Date(String(body.at));
      if (Number.isNaN(at.getTime())) {
        throw new HttpError(400, "Data/hora da batida inválida.");
      }
    } else {
      at = new Date();
    }
    const now = new Date();
    if (at.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
      throw new HttpError(
        400,
        "Não é permitido registrar batidas no futuro (tolerância máxima de 5 minutos).",
      );
    }
    if (at.getTime() < now.getTime() - MAX_BACKDAYS * 24 * 3600 * 1000) {
      throw new HttpError(
        400,
        `Só é possível registrar batidas dos últimos ${MAX_BACKDAYS} dias. Para datas anteriores, solicite a edição ao administrador.`,
      );
    }

    const note = String(body?.note ?? "").trim().slice(0, 280) || null;

    // última batida do usuário até o momento informado -> valida a sequência
    const [last] = await db
      .select()
      .from(punches)
      .where(and(eq(punches.userId, user.id), lte(punches.at, at)))
      .orderBy(desc(punches.at))
      .limit(1);
    const allowed = nextAllowed((last?.type ?? null) as PunchType | null);
    if (!allowed.includes(type)) {
      throw new HttpError(
        409,
        `Batida não permitida: após "${
          last ? PUNCH_LABELS[last.type] : "nenhuma batida"
        }" só é possível registrar ${allowed
          .map((t) => `"${PUNCH_LABELS[t]}"`)
          .join(" ou ")}.`,
      );
    }

    const [created] = await db
      .insert(punches)
      .values({ userId: user.id, type, at, note })
      .returning();
    return json({ punch: toPunchDTO(created, user) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
