import { z } from "zod";
import type { LlamarRpc } from "../datos/supabase.js";
import { LINEAS_EN_OPERACION } from "./osm.js";

const lineas = z.array(z.enum([...LINEAS_EN_OPERACION, "L7"])).min(1);

export const estacionMetro = z.object({
  nombre: z.string(),
  lineas,
  lat: z.number(),
  lng: z.number(),
});
export type EstacionMetro = z.infer<typeof estacionMetro>;
export const estacionCercana = estacionMetro.extend({ distancia_m: z.number().int() });
export type EstacionCercana = z.infer<typeof estacionCercana>;

const filaRed = z.object({
  nombre: z.string(),
  lineas,
  est_lat: z.number(),
  est_lng: z.number(),
});
const filaCercana = filaRed.extend({ distancia_m: z.number().int() });

export const MAX_ESTACIONES = 5;
const coord = (x: number) => Math.round(x * 1e5) / 1e5;

export interface RepositorioMetro {
  /** Red completa, para el mapa. */
  listar(): Promise<EstacionMetro[]>;
  /** Estaciones a menos de radio_m de un punto, por distancia (máx. 5). */
  cercanas(c: { lat: number; lng: number; radio_m: number }): Promise<EstacionCercana[]>;
}

/** RPC sobre la tabla precargada con `npm run seed:metro`. */
export function metroSupabase(rpc: LlamarRpc): RepositorioMetro {
  return {
    async listar() {
      const filas = z.array(filaRed).parse(await rpc("listar_estaciones_metro", {}));
      return filas.map((f) => ({
        nombre: f.nombre,
        lineas: f.lineas,
        lat: coord(f.est_lat),
        lng: coord(f.est_lng),
      }));
    },
    async cercanas({ lat, lng, radio_m }) {
      const filas = z
        .array(filaCercana)
        .parse(await rpc("buscar_estaciones_metro", { lat, lng, radio_m, k: MAX_ESTACIONES }));
      return filas.map((f) => ({
        nombre: f.nombre,
        lineas: f.lineas,
        distancia_m: f.distancia_m,
        lat: coord(f.est_lat),
        lng: coord(f.est_lng),
      }));
    },
  };
}
