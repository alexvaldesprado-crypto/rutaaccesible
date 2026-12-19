import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { leerEnv } from "../config/env.js";

export interface ResultadoLimite {
  permitido: boolean;
  restante: number;
  reinicioMs: number;
}

export type Limitador = (clave: string) => Promise<ResultadoLimite>;

/** Sin límite (tests, o Redis sin configurar en desarrollo). */
export const sinLimite: Limitador = async () => ({
  permitido: true,
  restante: Infinity,
  reinicioMs: 0,
});

/**
 * Ventana deslizante en Upstash Redis. Si Redis no responde en 1 s la petición pasa
 * (fail-open): los endpoints de lectura no deben caerse por el rate limit.
 */
export function limitadorUpstash(
  prefijo: string,
  solicitudes: number,
  ventana: `${number} ${"s" | "m" | "h"}`,
  leer = leerEnv,
): Limitador {
  const url = leer("UPSTASH_REDIS_REST_URL");
  const token = leer("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return sinLimite;
  const rl = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(solicitudes, ventana),
    prefix: `rl:${prefijo}`,
    timeout: 1_000,
  });
  return async (clave) => {
    const r = await rl.limit(clave);
    return { permitido: r.success, restante: r.remaining, reinicioMs: r.reset };
  };
}
