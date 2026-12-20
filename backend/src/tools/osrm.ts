import { z } from "zod";
import { distanciaM } from "../dominio/geo.js";
import type { CacheJson } from "../lib/cache-json.js";
import { fetchConReintentos } from "../lib/http.js";
import { redondear } from "../lib/privacidad.js";

const URL_OSRM = "https://router.project-osrm.org/route/v1/driving";
const AGENTE = "RutaAccesible/0.1 (proyecto academico)";
const TTL_S = 3 * 60;
/** Respaldo sin red: la ruta por calles mide ~1,4 veces la línea recta; 22 km/h urbano promedio. */
export const FACTOR_DESVIO = 1.4;
export const VELOCIDAD_URBANA_KMH = 22;

export interface Punto {
  lat: number;
  lng: number;
}

export const ruta = z.object({
  duracion_min: z.number().int().min(1),
  distancia_km: z.number(),
  fuente: z.enum(["osrm", "estimacion"]),
});
export type Ruta = z.infer<typeof ruta>;

export type CalcularRuta = (origen: Punto, destino: Punto) => Promise<Ruta>;

export function estimarRuta(origen: Punto, destino: Punto): Ruta {
  const km = (distanciaM(origen, destino) * FACTOR_DESVIO) / 1_000;
  return {
    duracion_min: Math.max(1, Math.round((km / VELOCIDAD_URBANA_KMH) * 60)),
    distancia_km: Math.round(km * 10) / 10,
    fuente: "estimacion",
  };
}

const respuestaOsrm = z.object({
  code: z.literal("Ok"),
  routes: z.array(z.object({ duration: z.number(), distance: z.number() })).min(1),
});

/**
 * Servidor público de OSRM (sin tráfico; uso moderado). Coordenadas redondeadas a 3 decimales
 * antes de salir del backend (regla 6). Si OSRM falla, estimación local: nunca lanza.
 */
export function rutaOsrm(
  cache: CacheJson,
  registrar = (m: object) => console.log(JSON.stringify(m)),
): CalcularRuta {
  return async (origen, destino) => {
    const o = { lat: redondear(origen.lat), lng: redondear(origen.lng) };
    const d = { lat: redondear(destino.lat), lng: redondear(destino.lng) };
    const clave = `${o.lat},${o.lng};${d.lat},${d.lng}`;
    const guardada = ruta.safeParse(await cache.leer(clave));
    if (guardada.success) return guardada.data;
    try {
      const res = await fetchConReintentos(
        `${URL_OSRM}/${o.lng},${o.lat};${d.lng},${d.lat}?overview=false&alternatives=false`,
        { headers: { "User-Agent": AGENTE } },
        { intentos: 2, baseMs: 500, timeoutMs: 4_000 },
      );
      const cuerpo = respuestaOsrm.safeParse(await res.json().catch(() => null));
      if (res.ok && cuerpo.success) {
        const r0 = cuerpo.data.routes[0];
        if (r0) {
          const r: Ruta = {
            duracion_min: Math.max(1, Math.round(r0.duration / 60)),
            distancia_km: Math.round(r0.distance / 100) / 10,
            fuente: "osrm",
          };
          await cache.guardar(clave, r, TTL_S);
          return r;
        }
      }
    } catch {
      // Se usa la estimación local.
    }
    registrar({ evento: "osrm_respaldo" });
    return estimarRuta(o, d);
  };
}
