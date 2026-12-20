import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { leerEnv } from "../config/env.js";
import { DIMENSIONES, MODELO_EMBEDDINGS } from "./voyage.js";

/** Caché del embedding de cada pregunta: una pregunta repetida no vuelve a llamar a Voyage. */
export interface CacheEmbeddings {
  leer(texto: string): Promise<number[] | null>;
  guardar(texto: string, vector: number[]): Promise<void>;
}

export const TTL_CACHE_S = 24 * 60 * 60;
const TIMEOUT_CACHE_MS = 1_000;

/** Misma pregunta con otras mayúsculas o espacios → misma entrada. */
export function normalizarPregunta(texto: string): string {
  return texto.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Clave sin el texto en claro (la pregunta puede traer datos personales). */
export function claveCache(texto: string): string {
  const hash = createHash("sha256").update(normalizarPregunta(texto)).digest("hex");
  return `rag:emb:${MODELO_EMBEDDINGS}:${hash}`;
}

export const sinCache: CacheEmbeddings = {
  leer: async () => null,
  guardar: async () => undefined,
};

function conTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rechazar) =>
      setTimeout(() => rechazar(new Error("timeout")), TIMEOUT_CACHE_MS),
    ),
  ]);
}

/** Upstash Redis con fail-open: si Redis falla o tarda, se sigue sin caché. */
export function cacheUpstash(leer = leerEnv): CacheEmbeddings {
  const url = leer("UPSTASH_REDIS_REST_URL");
  const token = leer("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return sinCache;
  const redis = new Redis({ url, token });
  return {
    async leer(texto) {
      try {
        const v = await conTimeout(redis.get<unknown>(claveCache(texto)));
        return Array.isArray(v) && v.length === DIMENSIONES && v.every((x) => typeof x === "number")
          ? (v as number[])
          : null;
      } catch {
        return null;
      }
    },
    async guardar(texto, vector) {
      try {
        await conTimeout(redis.set(claveCache(texto), vector, { ex: TTL_CACHE_S }));
      } catch {
        // Sin caché no se rompe nada: la próxima vez se vuelve a calcular.
      }
    },
  };
}
