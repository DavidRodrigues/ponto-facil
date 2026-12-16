import { destroySession } from "@/lib/auth";
import { handleError, json } from "@/lib/http";

export async function POST() {
  try {
    await destroySession();
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
