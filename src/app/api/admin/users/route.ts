import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ROLES, users, type Role } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { toUserDTO, type UserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { hashPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/admin/users — lista usuários (com nº de batidas)
export async function GET() {
  try {
    await requireAdmin();
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        active: users.active,
        createdAt: users.createdAt,
        punchesCount:
          sql<number>`(select count(*)::int from punches p where p.user_id = users.id)`,
      })
      .from(users)
      .orderBy(asc(users.createdAt));
    const list: UserDTO[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      active: r.active,
      createdAt: r.createdAt.toISOString(),
      punchesCount: Number(r.punchesCount),
    }));
    return json({ users: list });
  } catch (e) {
    return handleError(e);
  }
}

// POST /api/admin/users  { name, email, password, role }
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => null);
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const role = String(body?.role ?? "employee") as Role;

    if (name.length < 2) throw new HttpError(400, "Nome deve ter ao menos 2 caracteres.");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "E-mail inválido.");
    if (password.length < 6) throw new HttpError(400, "Senha deve ter ao menos 6 caracteres.");
    if (!ROLES.includes(role)) throw new HttpError(400, "Papel inválido (use employee ou admin).");

    const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (existing) throw new HttpError(409, "Já existe um usuário com este e-mail.");

    const [created] = await db
      .insert(users)
      .values({ name, email, passwordHash: hashPassword(password), role })
      .returning();
    return json({ user: toUserDTO(created) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
