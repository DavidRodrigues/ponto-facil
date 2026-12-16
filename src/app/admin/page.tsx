import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import AppShell from "@/components/AppShell";
import AdminClient from "@/components/AdminClient";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { toUserDTO } from "@/lib/dto";
import { APP_TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user || !user.active) redirect("/login");
  if (user.role !== "admin") redirect("/");

  const allUsers = await db.select().from(users).orderBy(asc(users.name));

  return (
    <AppShell user={user}>
      <AdminClient
        adminId={user.id}
        initialUsers={allUsers.map((u) => toUserDTO(u))}
        tz={APP_TZ}
      />
    </AppShell>
  );
}
