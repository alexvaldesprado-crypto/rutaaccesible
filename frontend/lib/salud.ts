export type EstadoConexion = "cargando" | "disponible" | "limitado" | "error";

/** Traduce la respuesta de GET /api/health a un estado de la UI. */
export async function consultarSalud(
  fetcher: typeof fetch = fetch,
  timeoutMs = 8_000,
): Promise<Exclude<EstadoConexion, "cargando">> {
  try {
    const res = await fetcher("/api/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "error";
    const cuerpo = (await res.json()) as { status?: unknown };
    return cuerpo.status === "ok" ? "disponible" : "limitado";
  } catch {
    return "error";
  }
}
