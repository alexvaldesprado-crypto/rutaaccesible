import { z } from "zod";
import { COMUNAS, RADIO_MAX_M, RADIO_POR_DEFECTO_M } from "../dominio/alcance.js";

export const estadoEstimado = z.enum(["libre", "ocupado", "mal_uso", "inexistente", "sin_datos"]);

/** Query de GET /api/estacionamientos. */
export const consultaBusqueda = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radio: z.coerce.number().int().min(1).max(RADIO_MAX_M).default(RADIO_POR_DEFECTO_M),
  comuna: z.enum(COMUNAS).optional(),
});
export type ConsultaBusqueda = z.infer<typeof consultaBusqueda>;

const base = {
  id: z.guid(),
  comuna: z.enum(COMUNAS),
  direccion: z.string().nullable(),
  capacidad: z.number().int().nullable(),
  fuente: z.string(),
  verificado: z.boolean().nullable(),
  lat: z.number(),
  lng: z.number(),
  estado_estimado: estadoEstimado,
  ultimo_reporte: z.string().nullable(),
};

export const plazaCercana = z.object({ ...base, distancia_m: z.number().int() });
export type PlazaCercana = z.infer<typeof plazaCercana>;

export const respuestaBusqueda = z.object({
  estacionamientos: z.array(plazaCercana),
  total: z.number().int(),
  radio_m: z.number().int(),
});

export const detallePlaza = z.object({
  ...base,
  actualizado_en: z.string().nullable(),
  reportes_vigentes: z.record(z.string(), z.number().int()),
  ultimos_reportes: z.array(z.object({ estado: z.string(), creado_en: z.string() })),
});
export type DetallePlaza = z.infer<typeof detallePlaza>;

/** Fila tal como la devuelve la RPC buscar_estacionamientos (columnas plaza_*). */
export const filaRpcBusqueda = z.object({
  id: z.guid(),
  plaza_comuna: z.enum(COMUNAS),
  direccion: z.string().nullable(),
  capacidad: z.number().int().nullable(),
  fuente: z.string(),
  verificado: z.boolean().nullable(),
  plaza_lat: z.number(),
  plaza_lng: z.number(),
  distancia_m: z.number().int(),
  estado_estimado: estadoEstimado,
  ultimo_reporte: z.string().nullable(),
});
