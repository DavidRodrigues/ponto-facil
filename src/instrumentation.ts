// Executa ao iniciar o servidor Next.js (runtime node): garante que exista
// pelo menos um usuário administrador e uma conta demo com dados de exemplo.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { seedIfEmpty } = await import("@/db/seed");
    await seedIfEmpty();
  } catch (err) {
    console.error("[instrumentation] falha ao executar seed:", err);
  }
}
