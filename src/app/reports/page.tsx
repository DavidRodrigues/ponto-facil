import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import AppShell from "@/components/AppShell";
import ReportsClient from "@/components/ReportsClient";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { APP_TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user || !user.active) redirect("/login");

  const allUsers =
    user.role === "admin"
      ? await db.select().from(users).orderBy(asc(users.name))
      : [];

  return (
    <AppShell user={user}>
      <ReportsClient
        isAdmin={user.role === "admin"}
        users={allUsers.map((u) => toUserDTO(u))}
        tz={APP_TZ}
      />
    </AppShell>
  );
}
