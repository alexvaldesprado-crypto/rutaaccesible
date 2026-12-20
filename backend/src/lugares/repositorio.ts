import { z } from "zod";
import type { LlamarRpc } from "../datos/supabase.js";
import { COMUNAS } from "../dominio/alcance.js";
import { TIPOS_LUGAR, type TipoLugar } from "./osm.js";

export const lugar = z.object({
  nombre: z.string(),
  tipo: z.enum(TIPOS_LUGAR),
  comuna: z.enum(COMUNAS),
  distancia_m: z.number().int(),
  lat: z.number(),
  lng: z.number(),
});
export type Lugar = z.infer<typeof lugar>;

const fila = z.object({
  id: z.guid(),
  nombre: z.string(),
  lugar_tipo: z.enum(TIPOS_LUGAR),
  lugar_comuna: z.enum(COMUNAS),
  distancia_m: z.number().int(),
  lugar_lat: z.number(),
  lugar_lng: z.number(),
});

export const MAX_LUGARES = 10;

export type BuscarLugares = (c: {
  tipo: TipoLugar;
  lat: number;
  lng: number;
  radio_m: number;
}) => Promise<Lugar[]>;

/** RPC buscar_lugares sobre la tabla precargada con `npm run seed:lugares`. */
export function lugaresSupabase(rpc: LlamarRpc): BuscarLugares {
  return async ({ tipo, lat, lng, radio_m }) => {
    const filas = z
      .array(fila)
      .parse(await rpc("buscar_lugares", { lat, lng, radio_m, tipo, k: MAX_LUGARES }));
    return filas.map((f) => ({
      nombre: f.nombre,
      tipo: f.lugar_tipo,
      comuna: f.lugar_comuna,
      distancia_m: f.distancia_m,
      lat: Math.round(f.lugar_lat * 1e5) / 1e5,
      lng: Math.round(f.lugar_lng * 1e5) / 1e5,
    }));
  };
}
