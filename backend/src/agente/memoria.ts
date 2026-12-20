import { Redis } from "@upstash/redis";
import { z } from "zod";
import { leerEnv } from "../config/env.js";

/** Memoria de sesión (spec.md §7): últimos 20 mensajes, 24 h. Solo texto: nunca resultados de tools. */
export const MAX_MENSAJES = 20;
export const TTL_MEMORIA_S = 24 * 60 * 60;
const MAX_TEXTO = 2_000;
const TIMEOUT_MS = 1_000;

export const mensajeMemoria = z.object({
  rol: z.enum(["user", "assistant"]),
  texto: z.string(),
  /** Tools que respaldaron esa respuesta: sin esto, el modelo cree que inventó datos de antes. */
  tools: z.array(z.string()).optional(),
  /**
   * Estacionamientos que mostró esa respuesta (máx. 13: 8 reservados + 5 de uso público): con el id, "repórtalo" o "el primero"
   * no necesitan repetir la búsqueda (una iteración de Sonnet menos).
   */
  estacionamientos: z
    .array(z.object({ id: z.guid(), direccion: z.string().nullable() }))
    .max(13)
    .optional(),
  /** false si el evaluador no dio veredicto (caído o timeout): el historial lo marca así. */
  verificado: z.literal(false).optional(),
});
export type MensajeMemoria = z.infer<typeof mensajeMemoria>;

export interface Memoria {
  cargar(sesionId: string): Promise<MensajeMemoria[]>;
  guardar(sesionId: string, mensajes: MensajeMemoria[]): Promise<void>;
}

export const claveMemoria = (sesionId: string) => `sesion:${sesionId}:mensajes`;

const conTimeout = <T>(p: Promise<T>) =>
  Promise.race([
    p,
    new Promise<T>((_, rechazar) => setTimeout(() => rechazar(new Error("timeout")), TIMEOUT_MS)),
  ]);

/** Upstash Redis con fail-open: si Redis falla, la conversación sigue sin memoria. */
export function memoriaUpstash(leer = leerEnv): Memoria {
  const url = leer("UPSTASH_REDIS_REST_URL");
  const token = leer("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) return memoriaEnMemoria();
  const redis = new Redis({ url, token });
  return {
    async cargar(sesionId) {
      try {
        const filas = await conTimeout(
          redis.lrange<unknown>(claveMemoria(sesionId), -MAX_MENSAJES, -1),
        );
        return filas.flatMap((f) => {
          const m = mensajeMemoria.safeParse(f);
          return m.success ? [m.data] : [];
        });
      } catch {
        return [];
      }
    },
    async guardar(sesionId, mensajes) {
      if (mensajes.length === 0) return;
      const clave = claveMemoria(sesionId);
      try {
        const p = redis.pipeline();
        p.rpush(clave, ...mensajes.map((m) => ({ ...m, texto: m.texto.slice(0, MAX_TEXTO) })));
        p.ltrim(clave, -MAX_MENSAJES, -1);
        p.expire(clave, TTL_MEMORIA_S);
        await conTimeout(p.exec());
      } catch {
        // Sin memoria no se rompe el turno.
      }
    },
  };
}

/** En memoria del proceso: tests y desarrollo sin Redis. */
export function memoriaEnMemoria(): Memoria {
  const datos = new Map<string, MensajeMemoria[]>();
  return {
    async cargar(id) {
      return (datos.get(id) ?? []).slice(-MAX_MENSAJES);
    },
    async guardar(id, mensajes) {
      datos.set(id, [...(datos.get(id) ?? []), ...mensajes].slice(-MAX_MENSAJES));
    },
  };
}
