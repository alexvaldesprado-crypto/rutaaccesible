import { Redis } from "@upstash/redis";
import { leerEnv } from "../config/env.js";

/** Caché corta de respuestas externas (Overpass, OSRM). Fail-open: si Redis falla, se sigue sin caché. */
export interface CacheJson {
  leer(clave: string): Promise<unknown>;
  guardar(clave: string, valor: unknown, ttlS: number): Promise<void>;
}

export const sinCacheJson: CacheJson = { leer: async () => null, guardar: async () => undefined };

const TIMEOUT_MS = 1_000;
const conTimeout = <T>(p: Promise<T>) =>
  Promise.race([
    p,
    new Promise<T>((_, rechazar) => setTimeout(() => rechazar(new Error("timeout")), TIMEOUT_MS)),
  ]);

export function cacheJsonUpstash(prefijo: string, leer = leerEnv): CacheJson {
  const url = leer("UPSTASH_REDIS_REST_URL");
  const token = leer("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return sinCacheJson;
  const redis = new Redis({ url, token });
  return {
    async leer(clave) {
      try {
        return await conTimeout(redis.get<unknown>(`${prefijo}:${clave}`));
      } catch {
        return null;
      }
    },
    async guardar(clave, valor, ttlS) {
      try {
        await conTimeout(redis.set(`${prefijo}:${clave}`, valor, { ex: ttlS }));
      } catch {
        // Sin caché no se rompe nada.
      }
    },
  };
}
