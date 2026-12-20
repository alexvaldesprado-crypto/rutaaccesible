import { z } from "zod";
import { RADIO_MAX_M, dentroDelAlcance } from "../dominio/alcance.js";
import { exito, fallo } from "../lib/resultado.js";
import { estacionCercana } from "../metro/repositorio.js";
import type { Tool } from "./tipos.js";

const inputSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radio_m: z.number().int().min(100).max(RADIO_MAX_M).default(1_500),
});

const outputSchema = z.object({
  estaciones: z.array(estacionCercana),
  fuente: z.literal("openstreetmap"),
});

export const buscarMetro: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "buscar_metro",
  descripcion:
    "Busca las estaciones del Metro de Santiago más cercanas a un punto (máx. 5), con sus líneas y distancia, desde OpenStreetMap. Solo nombre, líneas y ubicación: no hay datos de ascensores ni de accesibilidad de las estaciones. Solo las 4 comunas; radio máximo 3.000 m.",
  inputSchema,
  outputSchema,
  async ejecutar({ lat, lng, radio_m }, { deps }) {
    if (!dentroDelAlcance(lat, lng)) {
      return fallo(
        "fuera_de_alcance",
        "Por ahora solo cubrimos Santiago Centro, Providencia, Las Condes y Ñuñoa.",
      );
    }
    // La red sale de las 4 comunas: el agente solo responde con estaciones dentro del alcance.
    const estaciones = (await deps.metro.cercanas({ lat, lng, radio_m })).filter((e) =>
      dentroDelAlcance(e.lat, e.lng),
    );
    return exito({ estaciones, fuente: "openstreetmap" });
  },
};
