import { z } from "zod";
import type { FalloLlm, Llm } from "../llm/llm.js";
import type { Fragmento, ModoBusqueda, ResultadoBusqueda } from "./buscar.js";

/** Frase exacta de prompts/03_contenido.md (regla 2) cuando la guía no responde. */
export const SIN_RESPUESTA = "Esa información no está en la guía de RutaAccesible.";
export const MAX_PREGUNTA = 500;
const MAX_EXTRACTO = 400;

/** Salida estructurada del LLM (esquema_salida de prompts/03_contenido.md). */
export const salidaLlmRag = z.object({
  respuesta: z.string().min(1).max(1_200),
  citas: z.array(z.string()),
});

export const cita = z.object({
  slug: z.string(),
  titulo: z.string(),
  fuente_url: z.url(),
  fragmento: z.string(),
});
export type Cita = z.infer<typeof cita>;

/** Contrato de POST /api/rag/ask (spec.md §6). */
export const respuestaRag = z.object({ respuesta: z.string(), citas: z.array(cita) });
export type RespuestaRag = z.infer<typeof respuestaRag>;

export type ResultadoRag =
  | { ok: true; datos: RespuestaRag; modo: ModoBusqueda; cache: boolean }
  | { ok: false; fallo: FalloLlm };

/**
 * Los fragmentos y la pregunta vienen de fuera: se neutralizan las etiquetas para que nadie
 * pueda cerrar <datos_externos>, <pregunta> u otra etiqueta del agente y escribir fuera (regla 5).
 */
export function neutralizar(texto: string): string {
  return texto.replace(
    /<\/?\s*(datos_externos|pregunta|mensaje|historial|contexto|revision_interna|respuesta_esperada)\b[^>]*>/gi,
    "[etiqueta eliminada]",
  );
}

export function mensajeUsuario(pregunta: string, fragmentos: Fragmento[]): string {
  const bloques = fragmentos.map(
    (f) =>
      `<datos_externos fuente="rag:${f.slug}">\n${neutralizar(f.contenido)}\n</datos_externos>`,
  );
  return [`<pregunta>${neutralizar(pregunta)}</pregunta>`, ...bloques].join("\n\n");
}

/** Texto del fragmento sin el título y el encabezado que agrega la ingesta. */
export function extracto(f: Fragmento): string {
  const cuerpo = f.contenido.replace(/^[^\n]*\n## [^\n]*\n+/, "").trim();
  return cuerpo.length <= MAX_EXTRACTO ? cuerpo : `${cuerpo.slice(0, MAX_EXTRACTO - 1).trimEnd()}…`;
}

/** Solo slugs presentes en los fragmentos (regla 4 del prompt), sin repetir, con su mejor fragmento. */
export function resolverCitas(slugs: string[], fragmentos: Fragmento[]): Cita[] {
  const vistos = new Set<string>();
  const citas: Cita[] = [];
  for (const slug of slugs) {
    const f = fragmentos.find((x) => x.slug === slug);
    if (!f || vistos.has(slug)) continue;
    vistos.add(slug);
    citas.push({ slug, titulo: f.titulo, fuente_url: f.fuente_url, fragmento: extracto(f) });
  }
  return citas;
}

/** Respuesta con citas a partir de los fragmentos recuperados (Sonnet, prompts/03_contenido.md). */
export async function responderConGuia(
  pregunta: string,
  busqueda: ResultadoBusqueda,
  deps: { llm: Llm; sistema: string },
): Promise<ResultadoRag> {
  const meta = { modo: busqueda.modo, cache: busqueda.cache };
  if (busqueda.fragmentos.length === 0) {
    return { ok: true, datos: { respuesta: SIN_RESPUESTA, citas: [] }, ...meta };
  }
  const r = await deps.llm.json({
    rol: "respuesta",
    etiqueta: "rag_respuesta",
    sistema: deps.sistema,
    mensajes: [{ role: "user", content: mensajeUsuario(pregunta, busqueda.fragmentos) }],
    esquema: salidaLlmRag,
    maxTokens: 1_024,
  });
  // "=== false" y no "!r.ok": el build de Vercel compila sin strictNullChecks y ahí "!" no estrecha la unión.
  if (r.ok === false) return r;
  const sinRespuesta = r.datos.respuesta.trim() === SIN_RESPUESTA;
  return {
    ok: true,
    datos: {
      respuesta: r.datos.respuesta.trim(),
      citas: sinRespuesta ? [] : resolverCitas(r.datos.citas, busqueda.fragmentos),
    },
    ...meta,
  };
}
