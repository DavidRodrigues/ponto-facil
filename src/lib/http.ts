export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function json<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}

export function handleError(e: unknown): Response {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error("[api] erro não tratado:", e);
  return Response.json({ error: "Erro interno do servidor." }, { status: 500 });
}
