import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ROLES, users, type Role } from "@/db/schema";
import { listAdminUsers } from "@/lib/admin-users";
import { requireAdmin } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { hashPassword } from "@/lib/password";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/admin/users — lista usuários com indicadores de ponto
export async function GET() {
  try {
    await requireAdmin();
    return json({ users: await listAdminUsers() });
  } catch (e) {
    return handleError(e);
  }
}

// POST /api/admin/users  { name, email, password, role, active? }
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new HttpError(400, "Corpo da requisição inválido.");
    }

    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const role = String(body.role ?? "employee") as Role;
    const active = body.active === undefined ? true : body.active;

    if (name.length < 2 || name.length > 120) {
      throw new HttpError(400, "O nome deve ter entre 2 e 120 caracteres.");
    }
    if (email.length > 254 || !EMAIL_RE.test(email)) {
      throw new HttpError(400, "Informe um e-mail válido.");
    }
    if (password.length < 6 || password.length > 128) {
      throw new HttpError(400, "A senha deve ter entre 6 e 128 caracteres.");
    }
    if (!ROLES.includes(role)) {
      throw new HttpError(400, "Perfil inválido. Use funcionário ou administrador.");
    }
    if (typeof active !== "boolean") {
      throw new HttpError(400, "O status do usuário é inválido.");
    }

    const existing = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (existing) {
      throw new HttpError(409, "Já existe um usuário com este e-mail.");
    }

    const [created] = await db
      .insert(users)
      .values({
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        active,
      })
      .returning();

    return json(
      { user: { ...toUserDTO(created, 0), lastPunchAt: null } },
      201,
    );
  } catch (e) {
    return handleError(e);
  }
}
