// Helper de fetch para componentes cliente — lança Error com a mensagem da API.
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error || `Erro inesperado (${res.status}).`,
    );
  }
  return data as T;
}
