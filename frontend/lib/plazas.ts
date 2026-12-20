import { z } from "zod";
import { COMUNAS, redondear, type Comuna, type Radio } from "./alcance";

export const ESTADOS = ["libre", "ocupado", "mal_uso", "inexistente", "sin_datos"] as const;
export type EstadoEstimado = (typeof ESTADOS)[number];

export const plazaCercana = z.object({
  id: z.string(),
  comuna: z.enum(COMUNAS),
  direccion: z.string().nullable(),
  capacidad: z.number().int().nullable(),
  fuente: z.string(),
  verificado: z.boolean().nullable(),
  /** "publico": de uso público; por norma debe tener `capacidad` cupos reservados (no verificado). */
  categoria: z.enum(["reservado", "publico"]).default("reservado"),
  cupos_totales: z.number().int().nullable().default(null),
  lat: z.number(),
  lng: z.number(),
  distancia_m: z.number().int(),
  estado_estimado: z.enum(ESTADOS),
  ultimo_reporte: z.string().nullable(),
});
export type PlazaCercana = z.infer<typeof plazaCercana>;

export const respuestaBusqueda = z.object({
  estacionamientos: z.array(plazaCercana),
  total: z.number().int(),
  radio_m: z.number().int(),
});
export type RespuestaBusqueda = z.infer<typeof respuestaBusqueda>;

export interface Consulta {
  lat: number;
  lng: number;
  radio: Radio;
  comuna?: Comuna | undefined;
  /** false = solo reservados registrados. Por defecto se incluyen los de uso público. */
  publicos?: boolean | undefined;
}

export type FalloBusqueda = "sin_red" | "fuera_de_alcance" | "demasiadas_solicitudes" | "servidor";

export type ResultadoBusqueda =
  { ok: true; datos: RespuestaBusqueda } | { ok: false; fallo: FalloBusqueda };

/** Arma la URL con la ubicación ya redondeada (nunca la exacta). */
export function urlBusqueda(c: Consulta): string {
  const q = new URLSearchParams({
    lat: String(redondear(c.lat)),
    lng: String(redondear(c.lng)),
    radio: String(c.radio),
  });
  if (c.comuna) q.set("comuna", c.comuna);
  if (c.publicos === false) q.set("publicos", "no");
  return `/api/estacionamientos?${q.toString()}`;
}

export async function buscarPlazas(
  c: Consulta,
  fetcher: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<ResultadoBusqueda> {
  let res: Response;
  try {
    res = await fetcher(urlBusqueda(c), { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (res.status === 400) {
    const cuerpo = (await res.json().catch(() => null)) as { error?: { codigo?: string } } | null;
    if (cuerpo?.error?.codigo === "fuera_de_alcance")
      return { ok: false, fallo: "fuera_de_alcance" };
  }
  if (res.status === 429) return { ok: false, fallo: "demasiadas_solicitudes" };
  if (!res.ok) return { ok: false, fallo: "servidor" };
  const datos = respuestaBusqueda.safeParse(await res.json().catch(() => null));
  return datos.success ? { ok: true, datos: datos.data } : { ok: false, fallo: "servidor" };
}

/** Texto de un estacionamiento de uso público: lo que exige la norma, nunca como dato verificado. */
export function textoNorma(p: { capacidad: number | null; cupos_totales: number | null }): string {
  const n = p.capacidad ?? 1;
  const cupos = `${n} ${n === 1 ? "cupo reservado" : "cupos reservados"}`;
  const total = p.cupos_totales ? ` (de ${p.cupos_totales} en total)` : "";
  return `Uso público: por norma debería tener al menos ${cupos}${total}; no verificado`;
}
