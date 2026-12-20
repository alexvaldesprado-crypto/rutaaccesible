import { z } from "zod";
import { RADIO_MAX_M, dentroDelAlcance } from "../dominio/alcance.js";
import { exito, fallo } from "../lib/resultado.js";
import { TIPOS_LUGAR } from "../lugares/osm.js";
import { lugar, MAX_LUGARES } from "../lugares/repositorio.js";
import type { Tool } from "./tipos.js";

const inputSchema = z.object({
  tipo: z.enum(TIPOS_LUGAR),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radio_m: z.number().int().min(100).max(RADIO_MAX_M).default(1_500),
});

const outputSchema = z.object({
  lugares: z.array(lugar),
  total: z.number().int(),
  fuente: z.literal("openstreetmap"),
});

export const buscarLugares: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "buscar_lugares",
  descripcion:
    "Busca parques, restaurantes y cafés (tipo restaurante), atractivos (museos, miradores), entretención (bares, pubs, discotecas, cines, teatros, centros culturales) o bencineras cerca de un punto (datos de OpenStreetMap precargados), ordenados por distancia. Es información turística general (no filtra por accesibilidad: eso aplica solo a los estacionamientos). No trae precios de bencina. Solo las 4 comunas; radio máximo 3.000 m.",
  inputSchema,
  outputSchema,
  async ejecutar({ tipo, lat, lng, radio_m }, { deps }) {
    if (!dentroDelAlcance(lat, lng)) {
      return fallo(
        "fuera_de_alcance",
        "Por ahora solo cubrimos Santiago Centro, Providencia, Las Condes y Ñuñoa.",
      );
    }
    const lugares = await deps.lugares({ tipo, lat, lng, radio_m });
    return exito({
      lugares: lugares.slice(0, MAX_LUGARES),
      total: lugares.length,
      fuente: "openstreetmap",
    });
  },
};
