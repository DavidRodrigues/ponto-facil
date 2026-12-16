import { redirect } from "next/navigation";
import AdminClient from "@/components/AdminClient";
import AppShell from "@/components/AppShell";
import { listAdminUsers } from "@/lib/admin-users";
import { getCurrentUser } from "@/lib/auth";
import { APP_TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user || !user.active) redirect("/login");
  if (user.role !== "admin") redirect("/");

  const users = await listAdminUsers();

  return (
    <AppShell user={user}>
      <AdminClient initialUsers={users} tz={APP_TZ} />
    </AppShell>
  );
}
