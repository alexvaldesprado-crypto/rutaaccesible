import { z } from "zod";
import {
  COMUNAS,
  RADIO_MAX_M,
  RADIO_POR_DEFECTO_M,
  dentroDelAlcance,
  TEXTO_FUERA_DE_ALCANCE,
} from "../dominio/alcance.js";
import { estadoEstimado } from "../estacionamientos/esquemas.js";
import { exito, fallo } from "../lib/resultado.js";
import type { Tool } from "./tipos.js";

const NORMA_PUBLICOS =
  "Ley 20.422 y OGUC art. 2.4.2: tabla de cupos reservados según la capacidad total";

const inputSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radio_m: z.number().int().min(1).max(RADIO_MAX_M).default(RADIO_POR_DEFECTO_M),
  comuna: z.enum(COMUNAS).optional(),
});

const comun = {
  id: z.guid(),
  direccion: z.string().nullable(),
  comuna: z.enum(COMUNAS),
  distancia_m: z.number().int(),
  estado_estimado: estadoEstimado,
  ultimo_reporte: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
};

const outputSchema = z.object({
  /** Cupos reservados registrados (OSM, municipal o propios). */
  estacionamientos: z.array(z.object({ ...comun, cupos_reservados: z.number().int().nullable() })),
  /** De uso público: por norma deben tener cupos reservados; no verificados. */
  publicos: z.array(
    z.object({
      ...comun,
      cupos_exigidos_por_norma: z.number().int(),
      cupos_totales: z.number().int().nullable(),
    }),
  ),
  total: z.number().int(),
  total_publicos: z.number().int(),
  /** Norma de la que sale `cupos_exigidos_por_norma`: así el agente la cita con respaldo. */
  norma_publicos: z.literal(NORMA_PUBLICOS),
  radio_m: z.number().int(),
});

/** Máximos que se pasan al modelo: suficiente para elegir y corto para el contexto. */
const MAX_RESERVADOS = 8;
const MAX_PUBLICOS = 5;

export const buscarEstacionamientos: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "buscar_estacionamientos",
  descripcion:
    "Busca estacionamientos cerca de un punto, ordenados por distancia. Devuelve dos listas: `estacionamientos` (cupos reservados para personas con discapacidad registrados, con estado estimado y último reporte) y `publicos` (estacionamientos de uso público como malls o clínicas, que por norma —Ley 20.422 y OGUC 2.4.2— deben tener `cupos_exigidos_por_norma` cupos reservados, pero NO están verificados). Solo Santiago Centro, Providencia, Las Condes y Ñuñoa; radio máximo 3.000 m.",
  inputSchema,
  outputSchema,
  async ejecutar({ lat, lng, radio_m, comuna }, { deps }) {
    if (!dentroDelAlcance(lat, lng)) {
      return fallo("fuera_de_alcance", TEXTO_FUERA_DE_ALCANCE);
    }
    const todos = await deps.estacionamientos.buscar({
      lat,
      lng,
      radio: radio_m,
      ...(comuna ? { comuna } : {}),
    });
    const base = (p: (typeof todos)[number]) => ({
      id: p.id,
      direccion: p.direccion,
      comuna: p.comuna,
      distancia_m: p.distancia_m,
      estado_estimado: p.estado_estimado,
      ultimo_reporte: p.ultimo_reporte,
      lat: p.lat,
      lng: p.lng,
    });
    const reservados = todos.filter((p) => p.categoria !== "publico");
    const publicos = todos.filter((p) => p.categoria === "publico");
    return exito({
      estacionamientos: reservados
        .slice(0, MAX_RESERVADOS)
        .map((p) => ({ ...base(p), cupos_reservados: p.capacidad })),
      publicos: publicos.slice(0, MAX_PUBLICOS).map((p) => ({
        ...base(p),
        cupos_exigidos_por_norma: p.capacidad ?? 1,
        cupos_totales: p.cupos_totales,
      })),
      total: reservados.length,
      total_publicos: publicos.length,
      norma_publicos: NORMA_PUBLICOS,
      radio_m,
    });
  },
};
