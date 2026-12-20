import { z } from "zod";
import { dentroDelAlcance } from "../dominio/alcance.js";
import { dentroDeOrigen } from "../dominio/geo.js";
import { exito, fallo } from "../lib/resultado.js";
import type { Tool } from "./tipos.js";

const punto = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

type Punto = z.infer<typeof punto>;

/**
 * El modelo a veces manda el punto como texto ('{"lat":-33.4,"lng":-70.6}' o "-33.4,-70.6"):
 * eso es una coordenada, no un nombre de lugar, y se acepta.
 */
export function puntoDesdeTexto(texto: string): Punto | null {
  const t = texto.trim();
  if (t.startsWith("{")) {
    try {
      const r = punto.safeParse(JSON.parse(t));
      return r.success ? r.data : null;
    } catch {
      return null;
    }
  }
  const m = /^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(t);
  if (!m) return null;
  const r = punto.safeParse({ lat: Number(m[1]), lng: Number(m[2]) });
  return r.success ? r.data : null;
}

/** spec.md §7 admite texto; sin geocodificador (pendiente declarado) un nombre se rechaza con guía. */
const lugarOTexto = z.union([
  punto,
  z
    .string()
    .min(1)
    .max(200)
    .transform((t) => puntoDesdeTexto(t) ?? t),
]);
const inputSchema = z.object({ origen: lugarOTexto, destino: lugarOTexto });

const outputSchema = z.object({
  /** Sin datos de tráfico en el MVP (decisión del 19-dic-2026: OSRM en vez de Google Routes). */
  duracion_min: z.null(),
  duracion_sin_trafico_min: z.number().int().min(1),
  distancia_km: z.number(),
  fuente: z.enum(["osrm", "estimacion"]),
  resumen: z.string(),
  enlace_waze: z.url(),
});

export function resumenRuta(minutos: number, km: number, fuente: "osrm" | "estimacion"): string {
  const base = `Unos ${minutos} min en auto (${km.toLocaleString("es-CL")} km), tiempo estimado sin tráfico`;
  return fuente === "osrm"
    ? `${base}. Para ver el tráfico real, abre la ruta en Waze.`
    : `${base}, calculado en línea recta porque el servicio de rutas no respondió. Abre la ruta en Waze para un tiempo más preciso.`;
}

export const consultarTrafico: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "consultar_trafico",
  descripcion:
    "Estima el tiempo de viaje en auto entre dos puntos dados como coordenadas {lat, lng}. Es un tiempo SIN tráfico (OpenStreetMap/OSRM) y trae un enlace a Waze para ver el tráfico real. El destino debe estar en las 4 comunas; el origen, en la Región Metropolitana. Si solo tienes un nombre de lugar, búscalo antes con buscar_lugares.",
  inputSchema,
  outputSchema,
  async ejecutar({ origen, destino }, { deps }) {
    if (typeof origen === "string" || typeof destino === "string") {
      return fallo(
        "requiere_coordenadas",
        "Necesito el origen y el destino como coordenadas. Busca el lugar con buscar_lugares o usa la ubicación de la persona.",
      );
    }
    if (!dentroDelAlcance(destino.lat, destino.lng) || !dentroDeOrigen(origen.lat, origen.lng)) {
      return fallo(
        "fuera_de_alcance",
        "El destino debe estar en Santiago Centro, Providencia, Las Condes o Ñuñoa, y el origen en la Región Metropolitana.",
      );
    }
    const r = await deps.ruta(origen, destino);
    return exito({
      duracion_min: null,
      duracion_sin_trafico_min: r.duracion_min,
      distancia_km: r.distancia_km,
      fuente: r.fuente,
      resumen: resumenRuta(r.duracion_min, r.distancia_km, r.fuente),
      enlace_waze: `https://waze.com/ul?ll=${destino.lat},${destino.lng}&navigate=yes`,
    });
  },
};
