import { z } from "zod";
import { COMUNAS, RADIO_MAX_M, RADIO_POR_DEFECTO_M, dentroDelAlcance } from "../dominio/alcance.js";
import { estadoEstimado } from "../estacionamientos/esquemas.js";
import { exito, fallo } from "../lib/resultado.js";
import type { Tool } from "./tipos.js";

const inputSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radio_m: z.number().int().min(1).max(RADIO_MAX_M).default(RADIO_POR_DEFECTO_M),
  comuna: z.enum(COMUNAS).optional(),
});

const outputSchema = z.object({
  estacionamientos: z.array(
    z.object({
      id: z.guid(),
      direccion: z.string().nullable(),
      comuna: z.enum(COMUNAS),
      distancia_m: z.number().int(),
      estado_estimado: estadoEstimado,
      ultimo_reporte: z.string().nullable(),
      lat: z.number(),
      lng: z.number(),
    }),
  ),
  total: z.number().int(),
  radio_m: z.number().int(),
});

/** Máximo que se pasa al modelo: suficiente para elegir y corto para el contexto. */
const MAX_RESULTADOS = 8;

export const buscarEstacionamientos: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "buscar_estacionamientos",
  descripcion:
    "Busca estacionamientos reservados para personas con discapacidad cerca de un punto, ordenados por distancia, con su estado estimado (libre, ocupado, mal_uso, inexistente o sin_datos) y la fecha del último reporte. Solo Santiago Centro, Providencia, Las Condes y Ñuñoa; radio máximo 3.000 m.",
  inputSchema,
  outputSchema,
  async ejecutar({ lat, lng, radio_m, comuna }, { deps }) {
    if (!dentroDelAlcance(lat, lng)) {
      return fallo(
        "fuera_de_alcance",
        "Por ahora solo cubrimos Santiago Centro, Providencia, Las Condes y Ñuñoa.",
      );
    }
    const plazas = await deps.estacionamientos.buscar({
      lat,
      lng,
      radio: radio_m,
      ...(comuna ? { comuna } : {}),
    });
    return exito({
      estacionamientos: plazas.slice(0, MAX_RESULTADOS).map((p) => ({
        id: p.id,
        direccion: p.direccion,
        comuna: p.comuna,
        distancia_m: p.distancia_m,
        estado_estimado: p.estado_estimado,
        ultimo_reporte: p.ultimo_reporte,
        lat: p.lat,
        lng: p.lng,
      })),
      total: plazas.length,
      radio_m,
    });
  },
};
