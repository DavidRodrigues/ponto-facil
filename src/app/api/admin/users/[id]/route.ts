import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ROLES, users, type Role } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { hashPassword } from "@/lib/password";

// PATCH /api/admin/users/[id]  { name?, active?, role?, password? }
export async function PATCH(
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

    const target = await db.query.users.findFirst({ where: eq(users.id, id) });
    if (!target) throw new HttpError(404, "Usuário não encontrado.");

    const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2) throw new HttpError(400, "Nome deve ter ao menos 2 caracteres.");
      set.name = name;
    }
    if (body.active !== undefined) {
      if (body.active === false && target.id === admin.id) {
        throw new HttpError(400, "Você não pode desativar a própria conta.");
      }
      set.active = Boolean(body.active);
    }
    if (body.role !== undefined) {
      const role = String(body.role) as Role;
      if (!ROLES.includes(role)) throw new HttpError(400, "Papel inválido.");
      if (target.id === admin.id && role !== "admin") {
        throw new HttpError(400, "Você não pode remover o próprio acesso de administrador.");
      }
      set.role = role;
    }
    if (body.password !== undefined && String(body.password).length > 0) {
      const password = String(body.password);
      if (password.length < 6) throw new HttpError(400, "Senha deve ter ao menos 6 caracteres.");
      set.passwordHash = hashPassword(password);
    }

    const [updated] = await db
      .update(users)
      .set(set)
      .where(eq(users.id, id))
      .returning();
    return json({ user: toUserDTO(updated) });
  } catch (e) {
    return handleError(e);
  }
}

// DELETE /api/admin/users/[id]
export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    const { id } = await ctx.params;
    if (id === admin.id) {
      throw new HttpError(400, "Você não pode excluir a própria conta.");
    }
    const target = await db.query.users.findFirst({ where: eq(users.id, id) });
    if (!target) throw new HttpError(404, "Usuário não encontrado.");
    // batidas e sessões são removidas em cascata
    await db.delete(users).where(eq(users.id, id));
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
