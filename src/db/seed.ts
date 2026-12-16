import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { punches, users, type NewPunch } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import {
  APP_TZ,
  addDays,
  dateStrOf,
  startOfDay,
  tzParts,
  zonedTimeToUtc,
} from "@/lib/time";

/** Cria admin + funcionário demo (com batidas de exemplo) se não houver usuários. */
export async function seedIfEmpty(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(users);
  if (value > 0) return;

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@pontofacil.app").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const demoEmail = (process.env.DEMO_EMAIL || "maria@pontofacil.app").toLowerCase();
  const demoPassword = process.env.DEMO_PASSWORD || "123456";

  // idempotente: se outra instância já criou as contas, não duplica
  await db
    .insert(users)
    .values([
      {
        name: "Administrador",
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        role: "admin",
      },
      {
        name: "Maria Silva",
        email: demoEmail,
        passwordHash: hashPassword(demoPassword),
        role: "employee",
      },
    ])
    .onConflictDoNothing();
  const demo = await db.query.users.findFirst({
    where: eq(users.email, demoEmail),
  });
  if (!demo) return;

  // Batidas de exemplo para a conta demo: últimos 10 dias úteis.
  const now = new Date();
  const todayStr = dateStrOf(now, APP_TZ);
  const rows: NewPunch[] = [];
  let added = 0;
  for (let i = 1; i <= 25 && added < 10; i++) {
    const day = addDays(startOfDay(now, APP_TZ), -i, APP_TZ);
    const ds = dateStrOf(day, APP_TZ);
    if (ds === todayStr) continue;
    const p = tzParts(day, APP_TZ);
    const dow = new Date(Date.UTC(+p.y, +p.mo - 1, +p.d)).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const y = +p.y;
    const mo = +p.mo;
    const d = +p.d;
    const entryMin = 52 + ((i * 7) % 12); // 08:52 ~ 09:03 (alguns atrasos)
    const exitMin = 2 + ((i * 5) % 12); // 18:02 ~ 18:13
    rows.push(
      { userId: demo.id, type: "entry", at: zonedTimeToUtc(y, mo, d, 8, entryMin, 0, APP_TZ) },
      { userId: demo.id, type: "break_start", at: zonedTimeToUtc(y, mo, d, 12, 0, 0, APP_TZ) },
      { userId: demo.id, type: "break_end", at: zonedTimeToUtc(y, mo, d, 13, 0, 0, APP_TZ) },
      { userId: demo.id, type: "exit", at: zonedTimeToUtc(y, mo, d, 18, exitMin, 0, APP_TZ) },
    );
    added++;
  }
  if (rows.length > 0) {
    await db.insert(punches).values(rows);
  }
  console.log(
    `[seed] contas demo criadas -> admin: ${adminEmail} / ${adminPassword} | funcionário: ${demoEmail} / ${demoPassword}`,
  );
}
