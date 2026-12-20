/** Commit de este build (7 caracteres) o "local" fuera de Vercel. */
export const VERSION_WEB = process.env["NEXT_PUBLIC_VERSION_WEB"] ?? "local";

/** Versión publicada ahora mismo (GET /version, sin caché); null si no se pudo saber. */
export async function versionPublicada(fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetcher("/version", {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const d: unknown = await res.json();
    return typeof d === "object" && d !== null && "version" in d && typeof d.version === "string"
      ? d.version
      : null;
  } catch {
    return null;
  }
}

/** Hay que avisar solo si ambas versiones son conocidas, de Vercel y distintas. */
export function hayVersionNueva(actual: string, publicada: string | null): boolean {
  return publicada !== null && actual !== "local" && publicada !== "local" && publicada !== actual;
}
