import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { handleError, HttpError, json } from "@/lib/http";
import { verifyPassword } from "@/lib/password";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    if (!email || !password) {
      throw new HttpError(400, "Informe e-mail e senha.");
    }
    const user = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new HttpError(401, "E-mail ou senha inválidos.");
    }
    if (!user.active) {
      throw new HttpError(403, "Conta desativada. Contate o administrador.");
    }
    await createSession(user.id);
    return json({ ok: true, user: toUserDTO(user) });
  } catch (e) {
    return handleError(e);
  }
}
