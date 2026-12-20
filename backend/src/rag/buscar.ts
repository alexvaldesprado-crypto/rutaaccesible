import { z } from "zod";
import type { LlamarRpc } from "../datos/supabase.js";
import type { CacheEmbeddings } from "./cache.js";
import { aVectorPg, type Embeber } from "./voyage.js";

/** Top 5 de la fusión RRF (spec.md §8). */
export const K_FRAGMENTOS = 5;

export const fragmento = z.object({
  fragmento_id: z.guid(),
  slug: z.string().min(1),
  titulo: z.string().min(1),
  fuente_url: z.url(),
  seccion: z.string(),
  contenido: z.string(),
  puntaje: z.number(),
  rango_semantico: z.number().int().nullable(),
  rango_lexico: z.number().int().nullable(),
});
export type Fragmento = z.infer<typeof fragmento>;

/** "hibrido": embedding + texto. "solo_texto": Voyage no respondió (spec.md §8). */
export type ModoBusqueda = "hibrido" | "solo_texto";

export interface ResultadoBusqueda {
  fragmentos: Fragmento[];
  modo: ModoBusqueda;
  /** true si el embedding salió de la caché (no se llamó a Voyage). */
  cache: boolean;
}

export interface DepsBusqueda {
  embeber: Embeber;
  rpc: LlamarRpc;
  cache: CacheEmbeddings;
}

async function embeddingDeConsulta(
  pregunta: string,
  deps: DepsBusqueda,
): Promise<{ vector: number[] | null; cache: boolean }> {
  const guardado = await deps.cache.leer(pregunta);
  if (guardado) return { vector: guardado, cache: true };
  try {
    const { vectores } = await deps.embeber([pregunta], "query");
    const vector = vectores[0] ?? null;
    if (vector) await deps.cache.guardar(pregunta, vector);
    return { vector, cache: false };
  } catch {
    // ErrorEmbeddings (sin clave, 429 sostenido, 5xx, respuesta inválida): se sigue solo con texto.
    return { vector: null, cache: false };
  }
}

/** Embedding de la pregunta (con caché) + RPC híbrida. Si Voyage falla, busca solo por texto. */
export async function buscarFragmentos(
  pregunta: string,
  deps: DepsBusqueda,
  k = K_FRAGMENTOS,
): Promise<ResultadoBusqueda> {
  const { vector, cache } = await embeddingDeConsulta(pregunta, deps);
  const filas = await deps.rpc("buscar_fragmentos", {
    query_embedding: vector ? aVectorPg(vector) : null,
    query_text: pregunta,
    k,
  });
  return {
    fragmentos: z.array(fragmento).parse(filas),
    modo: vector ? "hibrido" : "solo_texto",
    cache,
  };
}
