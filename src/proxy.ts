import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const SESSION_COOKIE = "ponto_session";

// Guarda as páginas: sem cookie de sessão -> redireciona para /login.
// (As rotas de API fazem a própria validação e respondem 401 em JSON.)
export function proxy(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/history", "/reports", "/admin", "/admin/:path*"],
};
