import { z } from "zod";
import type { LlamarRpc } from "../datos/supabase.js";
import {
  detallePlaza,
  filaRpcBusqueda,
  type ConsultaBusqueda,
  type DetallePlaza,
  type PlazaCercana,
} from "./esquemas.js";

export interface RepositorioEstacionamientos {
  buscar(consulta: ConsultaBusqueda): Promise<PlazaCercana[]>;
  detalle(id: string): Promise<DetallePlaza | null>;
}

/** Implementación sobre las RPC de Supabase; valida con Zod todo lo que vuelve de la base. */
export function repositorioSupabase(rpc: LlamarRpc): RepositorioEstacionamientos {
  return {
    async buscar({ lat, lng, radio, comuna, publicos }) {
      const filas = z.array(filaRpcBusqueda).parse(
        await rpc("buscar_estacionamientos", {
          lat,
          lng,
          radio_m: radio,
          comuna: comuna ?? null,
          solo_reservados: publicos === "no",
        }),
      );
      return filas.map((f) => ({
        id: f.id,
        comuna: f.plaza_comuna,
        direccion: f.direccion,
        capacidad: f.capacidad,
        fuente: f.fuente,
        verificado: f.verificado,
        categoria: f.categoria,
        cupos_totales: f.cupos_totales,
        lat: f.plaza_lat,
        lng: f.plaza_lng,
        distancia_m: f.distancia_m,
        estado_estimado: f.estado_estimado,
        ultimo_reporte: f.ultimo_reporte,
      }));
    },
    async detalle(id) {
      const datos = await rpc("detalle_estacionamiento", { p_id: id });
      return datos === null ? null : detallePlaza.parse(datos);
    },
  };
}
