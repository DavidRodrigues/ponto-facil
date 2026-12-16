import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { punches } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { toPunchDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import {
  PUNCH_TYPES,
  validateSequence,
  type PunchType,
} from "@/lib/punches";

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

// PUT /api/punches/[id]  { type?, at?, note?, reason } — edição administrativa
export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new HttpError(400, "Corpo da requisição inválido.");
    }

    const existing = await db.query.punches.findFirst({
      where: eq(punches.id, id),
    });
    if (!existing) throw new HttpError(404, "Batida não encontrada.");

    const reason = String(body.reason ?? "").trim().slice(0, 280);
    if (!reason) {
      throw new HttpError(
        400,
        "Informe o motivo da alteração (obrigatório em edições administrativas).",
      );
    }

    let type = existing.type;
    if (body.type !== undefined && body.type !== null) {
      if (!PUNCH_TYPES.includes(body.type as PunchType)) {
        throw new HttpError(400, "Tipo de batida inválido.");
      }
      type = body.type as PunchType;
    }

    let at = existing.at;
    let originalAt = existing.originalAt;
    if (body.at !== undefined && body.at !== null && body.at !== "") {
      const parsed = new Date(String(body.at));
      if (Number.isNaN(parsed.getTime())) {
        throw new HttpError(400, "Data/hora inválida.");
      }
      if (parsed.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
        throw new HttpError(
          400,
          "Não é permitido definir batidas no futuro (tolerância máxima de 5 minutos).",
        );
      }
      if (parsed.getTime() !== existing.at.getTime()) {
        originalAt = originalAt ?? existing.at; // preserva o horário original
      }
      at = parsed;
    }

    const note =
      body.note === undefined
        ? existing.note
        : String(body.note ?? "").trim().slice(0, 280) || null;

    // revalida a sequência completa do usuário com a alteração aplicada
    const all = await db
      .select()
      .from(punches)
      .where(eq(punches.userId, existing.userId))
      .orderBy(asc(punches.at));
    const candidate = all
      .map((p) => (p.id === id ? { ...p, type, at } : p))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    const seqError = validateSequence(candidate.map((c) => c.type));
    if (seqError) throw new HttpError(409, seqError);

    const [updated] = await db
      .update(punches)
      .set({
        type,
        at,
        note,
        edited: true,
        editedBy: admin.id,
        editReason: reason,
        originalAt,
        updatedAt: new Date(),
      })
      .where(eq(punches.id, id))
      .returning();

    return json({ punch: toPunchDTO(updated) });
  } catch (e) {
    return handleError(e);
  }
}

// DELETE /api/punches/[id]?reason=... — exclusão administrativa
export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await ctx.params;
    const url = new URL(req.url);
    const reason = url.searchParams.get("reason")?.trim();
    if (!reason) {
      throw new HttpError(400, "Informe o motivo da exclusão (?reason=...).");
    }

    const existing = await db.query.punches.findFirst({
      where: eq(punches.id, id),
    });
    if (!existing) throw new HttpError(404, "Batida não encontrada.");

    const all = await db
      .select()
      .from(punches)
      .where(eq(punches.userId, existing.userId))
      .orderBy(asc(punches.at));
    const remaining = all
      .filter((p) => p.id !== id)
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    const seqError = validateSequence(remaining.map((r) => r.type));
    if (seqError) {
      throw new HttpError(409, `A exclusão invalidaria a sequência: ${seqError}`);
    }

    await db.delete(punches).where(eq(punches.id, id));
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
