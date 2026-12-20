import { z } from "zod";
import { COMUNAS } from "./alcance";
import { ESTADOS } from "./plazas";

export const ESTADOS_REPORTE = ["libre", "ocupado", "mal_uso", "inexistente"] as const;
export type EstadoReporte = (typeof ESTADOS_REPORTE)[number];

export const detallePlaza = z.object({
  id: z.string(),
  comuna: z.enum(COMUNAS),
  direccion: z.string().nullable(),
  capacidad: z.number().int().nullable(),
  fuente: z.string(),
  verificado: z.boolean().nullable(),
  categoria: z.enum(["reservado", "publico"]).default("reservado"),
  cupos_totales: z.number().int().nullable().default(null),
  lat: z.number(),
  lng: z.number(),
  estado_estimado: z.enum(ESTADOS),
  ultimo_reporte: z.string().nullable(),
  actualizado_en: z.string().nullable(),
  reportes_vigentes: z.record(z.string(), z.number().int()),
  ultimos_reportes: z.array(z.object({ estado: z.string(), creado_en: z.string() })),
});
export type DetallePlaza = z.infer<typeof detallePlaza>;

export type FalloDetalle = "no_encontrado" | "sin_red" | "servidor";

export async function cargarDetalle(
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true; datos: DetallePlaza } | { ok: false; fallo: FalloDetalle }> {
  let res: Response;
  try {
    res = await fetcher(`/api/estacionamientos/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (res.status === 404 || res.status === 400) return { ok: false, fallo: "no_encontrado" };
  if (!res.ok) return { ok: false, fallo: "servidor" };
  const d = detallePlaza.safeParse(await res.json().catch(() => null));
  return d.success ? { ok: true, datos: d.data } : { ok: false, fallo: "servidor" };
}

export type FalloReporte =
  | "no_autenticado"
  | "demasiadas_solicitudes"
  | "conflicto"
  | "no_encontrado"
  | "sin_red"
  | "servidor";

export interface PedidoReporte {
  estacionamientoId: string;
  estado: EstadoReporte;
  /** Una por confirmación: si se reintenta el mismo envío, el backend no lo duplica. */
  idempotencyKey: string;
  token: string;
}

export async function enviarReporte(
  p: PedidoReporte,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; fallo: FalloReporte }> {
  let res: Response;
  try {
    res = await fetcher("/api/reportes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.token}` },
      body: JSON.stringify({
        estacionamiento_id: p.estacionamientoId,
        estado: p.estado,
        idempotency_key: p.idempotencyKey,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (res.ok) return { ok: true };
  const porEstado: Record<number, FalloReporte> = {
    401: "no_autenticado",
    404: "no_encontrado",
    409: "conflicto",
    429: "demasiadas_solicitudes",
  };
  return { ok: false, fallo: porEstado[res.status] ?? "servidor" };
}

/** Deep links de navegación (coordenadas de la plaza, nunca las del usuario). */
export function enlacesNavegacion(lat: number, lng: number) {
  const destino = `${lat},${lng}`;
  return {
    googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving`,
    waze: `https://waze.com/ul?ll=${destino}&navigate=yes`,
  };
}
