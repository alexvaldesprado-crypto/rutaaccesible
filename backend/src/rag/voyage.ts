import { z } from "zod";
import { leerEnv } from "../config/env.js";
import { fetchConReintentos, type OpcionesReintento } from "../lib/http.js";

/** Embeddings de Voyage AI (spec.md §8): voyage-4, 1.024 dimensiones. */
export const MODELO_EMBEDDINGS = "voyage-4";
export const DIMENSIONES = 1_024;
const URL_VOYAGE = "https://api.voyageai.com/v1/embeddings";
/**
 * Lotes acotados por cantidad y por tokens estimados (~3 caracteres por token en español): sin
 * método de pago, Voyage limita a 3 peticiones y 10.000 tokens por minuto.
 */
const LOTE_TEXTOS = 64;
export const LOTE_TOKENS = 8_000;
const tokensEstimados = (t: string) => Math.ceil(t.length / 3);

/** Agrupa textos en lotes que respetan los dos límites (un texto enorme va solo). */
export function lotes(textos: string[], maxTokens = LOTE_TOKENS): string[][] {
  const res: string[][] = [];
  let actual: string[] = [];
  let tokens = 0;
  for (const t of textos) {
    const n = tokensEstimados(t);
    if (actual.length > 0 && (tokens + n > maxTokens || actual.length >= LOTE_TEXTOS)) {
      res.push(actual);
      actual = [];
      tokens = 0;
    }
    actual.push(t);
    tokens += n;
  }
  if (actual.length > 0) res.push(actual);
  return res;
}

export type TipoEntrada = "document" | "query";

const respuestaVoyage = z.object({
  data: z.array(z.object({ index: z.number().int(), embedding: z.array(z.number()) })),
  usage: z.object({ total_tokens: z.number().int() }),
});

export class ErrorEmbeddings extends Error {
  constructor(readonly codigo: "no_configurado" | "no_disponible" | "invalido") {
    super(`Voyage: ${codigo}`);
    this.name = "ErrorEmbeddings";
  }
}

export interface ResultadoEmbeddings {
  vectores: number[][];
  tokens: number;
}

export type Embeber = (textos: string[], tipo: TipoEntrada) => Promise<ResultadoEmbeddings>;

/**
 * Cliente de embeddings con timeout y reintento con backoff + jitter solo en 429/5xx. Valida la
 * respuesta con Zod y comprueba la dimensión. Nunca incluye la clave ni el texto en los errores.
 */
export function embeberConVoyage(
  leer = leerEnv,
  reintento: OpcionesReintento = { intentos: 4, baseMs: 1_000, timeoutMs: 20_000 },
): Embeber {
  return async (textos, tipo) => {
    const clave = leer("VOYAGE_API_KEY");
    if (!clave) throw new ErrorEmbeddings("no_configurado");
    const vectores: number[][] = [];
    let tokens = 0;
    for (const lote of lotes(textos)) {
      let res: Response;
      try {
        res = await fetchConReintentos(
          URL_VOYAGE,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: MODELO_EMBEDDINGS,
              input: lote,
              input_type: tipo,
              output_dimension: DIMENSIONES,
            }),
          },
          reintento,
        );
      } catch {
        throw new ErrorEmbeddings("no_disponible");
      }
      if (!res.ok) throw new ErrorEmbeddings("no_disponible");
      const cuerpo = respuestaVoyage.safeParse(await res.json().catch(() => null));
      if (!cuerpo.success || cuerpo.data.data.length !== lote.length) {
        throw new ErrorEmbeddings("invalido");
      }
      const ordenados = [...cuerpo.data.data].sort((a, b) => a.index - b.index);
      if (ordenados.some((d) => d.embedding.length !== DIMENSIONES)) {
        throw new ErrorEmbeddings("invalido");
      }
      vectores.push(...ordenados.map((d) => d.embedding));
      tokens += cuerpo.data.usage.total_tokens;
    }
    return { vectores, tokens };
  };
}

/** Formato de texto que PostgREST convierte a `vector`: "[0.1,0.2,…]". */
export function aVectorPg(v: number[]): string {
  return `[${v.join(",")}]`;
}
