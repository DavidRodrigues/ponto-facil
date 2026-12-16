import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { ROLES, sessions, users, type Role } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { hashPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// PATCH /api/admin/users/[id]
// { name?, email?, active?, role?, password? }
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
    let passwordChanged = false;

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2 || name.length > 120) {
        throw new HttpError(400, "O nome deve ter entre 2 e 120 caracteres.");
      }
      set.name = name;
    }

    if (body.email !== undefined) {
      const email = String(body.email).trim().toLowerCase();
      if (email.length > 254 || !EMAIL_RE.test(email)) {
        throw new HttpError(400, "Informe um e-mail válido.");
      }
      const existing = await db.query.users.findFirst({
        where: and(eq(users.email, email), ne(users.id, id)),
      });
      if (existing) {
        throw new HttpError(409, "Já existe outro usuário com este e-mail.");
      }
      set.email = email;
    }

    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") {
        throw new HttpError(400, "O status do usuário é inválido.");
      }
      if (body.active === false && target.id === admin.id) {
        throw new HttpError(400, "Você não pode desativar a própria conta.");
      }
      set.active = body.active;
    }

    if (body.role !== undefined) {
      const role = String(body.role) as Role;
      if (!ROLES.includes(role)) {
        throw new HttpError(400, "Perfil inválido. Use funcionário ou administrador.");
      }
      if (target.id === admin.id && role !== "admin") {
        throw new HttpError(
          400,
          "Você não pode remover o próprio acesso de administrador.",
        );
      }
      set.role = role;
    }

    if (body.password !== undefined) {
      if (typeof body.password !== "string") {
        throw new HttpError(400, "A senha informada é inválida.");
      }
      if (body.password.length > 0) {
        if (body.password.length < 6 || body.password.length > 128) {
          throw new HttpError(400, "A senha deve ter entre 6 e 128 caracteres.");
        }
        set.passwordHash = hashPassword(body.password);
        passwordChanged = true;
      }
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(users)
        .set(set)
        .where(eq(users.id, id))
        .returning();

      // Uma conta desativada não deve manter sessões. Ao redefinir a senha
      // de outra pessoa, também encerramos os acessos antigos dela.
      if (set.active === false || (passwordChanged && target.id !== admin.id)) {
        await tx.delete(sessions).where(eq(sessions.userId, id));
      }

      return row;
    });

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

    // Batidas e sessões são removidas em cascata pelo banco de dados.
    await db.delete(users).where(eq(users.id, id));
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
