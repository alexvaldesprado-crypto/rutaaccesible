import { z } from "zod";

export const LINEAS = ["L1", "L2", "L3", "L4", "L4A", "L5", "L6", "L7"] as const;
export type Linea = (typeof LINEAS)[number];

/**
 * Color de cada línea y color de texto encima con contraste AA. El color nunca va solo: el código
 * de la línea siempre se escribe (WCAG 1.4.1).
 */
export const COLOR_LINEA: Record<Linea, { fondo: string; texto: string }> = {
  L1: { fondo: "#d9261c", texto: "#ffffff" },
  L2: { fondo: "#ffc20e", texto: "#1a1f29" },
  L3: { fondo: "#7a4e2d", texto: "#ffffff" },
  L4: { fondo: "#00509f", texto: "#ffffff" },
  L4A: { fondo: "#5bb8e8", texto: "#1a1f29" },
  L5: { fondo: "#007a3d", texto: "#ffffff" },
  L6: { fondo: "#7b3f98", texto: "#ffffff" },
  L7: { fondo: "#5b6472", texto: "#ffffff" },
};

export const nombreLinea = (l: Linea) => `Línea ${l.slice(1)}`;

export const estacionMetro = z.object({
  nombre: z.string(),
  lineas: z.array(z.enum(LINEAS)).min(1),
  lat: z.number(),
  lng: z.number(),
});
export type EstacionMetro = z.infer<typeof estacionMetro>;
const respuestaMetro = z.object({ estaciones: z.array(estacionMetro) });

export type FalloMetro = "sin_red" | "servidor";
export type ResultadoMetro =
  { ok: true; estaciones: EstacionMetro[] } | { ok: false; fallo: FalloMetro };

/** GET /api/metro: red completa (~130 estaciones). No lleva ubicación del usuario. */
export async function pedirMetro(
  fetcher: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<ResultadoMetro> {
  let res: Response;
  try {
    res = await fetcher("/api/metro", { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (!res.ok) return { ok: false, fallo: "servidor" };
  const d = respuestaMetro.safeParse(await res.json().catch(() => null));
  return d.success ? { ok: true, estaciones: d.data.estaciones } : { ok: false, fallo: "servidor" };
}

let enCurso: Promise<ResultadoMetro> | null = null;
/** La red casi no cambia: se pide una vez por visita; un fallo permite reintentar. */
export function cargarMetro(): Promise<ResultadoMetro> {
  enCurso ??= pedirMetro().then((r) => {
    if (!r.ok) enCurso = null;
    return r;
  });
  return enCurso;
}

/** Distancia en metros (haversine). */
export function metrosEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (g: number) => (g * Math.PI) / 180;
  const x =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x));
}

/** Las n estaciones más cercanas a un punto, dentro de maxM metros, redondeadas a 10 m. */
export function masCercanas(
  estaciones: EstacionMetro[],
  punto: { lat: number; lng: number },
  n = 3,
  maxM = 3_000,
): (EstacionMetro & { distancia_m: number })[] {
  return estaciones
    .map((e) => ({ ...e, distancia_m: Math.round(metrosEntre(punto, e) / 10) * 10 }))
    .filter((e) => e.distancia_m <= maxM)
    .sort((a, b) => a.distancia_m - b.distancia_m)
    .slice(0, n);
}

/** "Línea 1 y Línea 6" para leer en voz alta o en la lista. */
export function textoLineas(lineas: Linea[]): string {
  const ns = lineas.map(nombreLinea);
  return ns.length <= 1 ? (ns[0] ?? "") : `${ns.slice(0, -1).join(", ")} y ${ns.at(-1)}`;
}
