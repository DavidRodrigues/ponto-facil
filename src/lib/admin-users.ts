import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import type { UserDTO } from "./dto";

/**
 * Lista os usuários para a tela administrativa, incluindo indicadores de
 * ponto. Este módulo é somente do servidor e deve ser chamado apenas após
 * a verificação de que a sessão pertence a um administrador.
 */
export async function listAdminUsers(): Promise<UserDTO[]> {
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
      lastPunchAt:
        sql<Date | string | null>`(select max(p.at) from punches p where p.user_id = users.id)`,
    })
    .from(users)
    .orderBy(asc(users.name), asc(users.createdAt));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    punchesCount: Number(row.punchesCount),
    lastPunchAt: row.lastPunchAt
      ? new Date(row.lastPunchAt).toISOString()
      : null,
  }));
}
