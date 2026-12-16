import { redirect } from "next/navigation";
import AdminUsersClient from "@/components/AdminUsersClient";
import AppShell from "@/components/AppShell";
import { listAdminUsers } from "@/lib/admin-users";
import { getCurrentUser } from "@/lib/auth";
import { APP_TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await getCurrentUser();
  if (!user || !user.active) redirect("/login");
  if (user.role !== "admin") redirect("/");

  const users = await listAdminUsers();

  return (
    <AppShell user={user}>
      <AdminUsersClient adminId={user.id} initialUsers={users} tz={APP_TZ} />
    </AppShell>
  );
}
