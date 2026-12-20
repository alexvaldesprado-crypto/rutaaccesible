import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { z } from "zod";
import { leerEnv } from "../config/env.js";
import { ESTADOS_REPORTE } from "../reportes/esquemas.js";

/** Vida de una propuesta de reporte: 5 minutos (spec.md §7, regla 4). */
export const TTL_PROPUESTA_S = 300;

export const propuesta = z.object({
  sesion_id: z.string().min(1),
  usuario_id: z.guid(),
  estacionamiento_id: z.guid(),
  estado: z.enum(ESTADOS_REPORTE),
});
export type Propuesta = z.infer<typeof propuesta>;

/**
 * Propuestas de escritura pendientes de confirmación humana. `crear` nunca escribe en la base;
 * `consumir` (solo POST /api/agent/confirm) lee y borra en una operación: un solo uso.
 */
export interface AlmacenPropuestas {
  crear(p: Propuesta): Promise<string>;
  consumir(token: string): Promise<Propuesta | null>;
}

export const clavePropuesta = (token: string) => `confirmacion:${token}`;

export class ErrorPropuestas extends Error {
  constructor() {
    super("almacén de propuestas no disponible");
    this.name = "ErrorPropuestas";
  }
}

/** Upstash Redis. Fail-closed: sin Redis no hay propuesta (y por lo tanto no hay escritura). */
export function propuestasUpstash(leer = leerEnv): AlmacenPropuestas {
  const url = leer("UPSTASH_REDIS_REST_URL");
  const token = leer("UPSTASH_REDIS_REST_TOKEN");
  const redis = url && token ? new Redis({ url, token }) : null;
  return {
    async crear(p) {
      if (!redis) throw new ErrorPropuestas();
      const t = randomUUID();
      try {
        // nx: un token nunca pisa otra propuesta.
        const ok = await redis.set(clavePropuesta(t), propuesta.parse(p), {
          ex: TTL_PROPUESTA_S,
          nx: true,
        });
        if (ok !== "OK") throw new ErrorPropuestas();
      } catch {
        throw new ErrorPropuestas();
      }
      return t;
    },
    async consumir(t) {
      if (!redis) throw new ErrorPropuestas();
      if (!z.uuid().safeParse(t).success) return null;
      let valor: unknown;
      try {
        valor = await redis.getdel(clavePropuesta(t));
      } catch {
        throw new ErrorPropuestas();
      }
      const r = propuesta.safeParse(valor);
      return r.success ? r.data : null;
    },
  };
}

/** En memoria, para tests: misma semántica (TTL y un solo uso). */
export function propuestasEnMemoria(ahora = Date.now): AlmacenPropuestas & { tamano(): number } {
  const datos = new Map<string, { p: Propuesta; vence: number }>();
  return {
    async crear(p) {
      const t = randomUUID();
      datos.set(t, { p: propuesta.parse(p), vence: ahora() + TTL_PROPUESTA_S * 1_000 });
      return t;
    },
    async consumir(t) {
      const d = datos.get(t);
      datos.delete(t);
      return d && d.vence > ahora() ? d.p : null;
    },
    tamano: () => datos.size,
  };
}
