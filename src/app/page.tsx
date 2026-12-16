import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import HomeClient from "@/components/HomeClient";
import { getCurrentUser } from "@/lib/auth";
import { APP_TZ } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user || !user.active) redirect("/login");

  return (
    <AppShell user={user}>
      <HomeClient user={user} tz={APP_TZ} />
    </AppShell>
  );
}
