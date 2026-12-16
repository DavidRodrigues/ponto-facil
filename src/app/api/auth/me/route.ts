import { getCurrentUser } from "@/lib/auth";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Não autenticado." }, { status: 401 });
  }
  return json({ user });
}
