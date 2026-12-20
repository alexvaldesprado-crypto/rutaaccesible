import { z } from "zod";
import type { Llm } from "../llm/llm.js";
import { neutralizar } from "../rag/responder.js";

/** esquema_salida de prompts/06_evaluacion.md. */
export const veredicto = z.object({
  aprobado: z.boolean(),
  puntaje: z.number().int().min(0).max(10),
  problemas: z.array(z.string().max(200)).max(8),
});
export type Veredicto = z.infer<typeof veredicto>;

/** Tope de datos de tools que ve el evaluador: alcanza para 8 estacionamientos o 5 fragmentos. */
const MAX_DATOS = 16_000;

export interface EntradaEvaluacion {
  pregunta: string;
  /** Bloque <historial> del turno (ya neutralizado), o "". */
  historial: string;
  /** Resultados de tools tal como los vio el modelo: <datos_externos fuente="tool:…">…. */
  datosTools: string[];
  respuesta: string;
  sesionIniciada: boolean;
  propuestaCreada: boolean;
}

export function mensajeEvaluacion(e: EntradaEvaluacion): string {
  let datos = e.datosTools.join("\n");
  if (datos.length > MAX_DATOS) datos = `${datos.slice(0, MAX_DATOS)}…[recortado]`;
  return [
    `<pregunta>${neutralizar(e.pregunta)}</pregunta>`,
    `<contexto sesion="${e.sesionIniciada ? "iniciada" : "sin_sesion"}" propuesta_de_reporte="${e.propuestaCreada ? "creada_pendiente_de_confirmar" : "ninguna"}" />`,
    e.historial.trim(),
    datos || "<sin_resultados_de_tools />",
    `<datos_externos fuente="respuesta">${neutralizar(e.respuesta)}</datos_externos>`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Haiku revisa la respuesta final (spec.md §7, paso 4). null si el evaluador no respondió. */
export async function evaluar(
  e: EntradaEvaluacion,
  deps: { llm: Llm; sistema: string },
): Promise<Veredicto | null> {
  const r = await deps.llm.json({
    rol: "evaluador",
    etiqueta: "evaluador",
    sistema: deps.sistema,
    mensajes: [{ role: "user", content: mensajeEvaluacion(e) }],
    esquema: veredicto,
  });
  if (r.ok === false) return null;
  // La regla del prompt se aplica también en el código: aprobado exige puntaje ≥ 7.
  return { ...r.datos, aprobado: r.datos.aprobado && r.datos.puntaje >= 7 };
}

/** Retroalimentación para la única regeneración. */
export function mensajeRegeneracion(problemas: string[]): string {
  const lista = problemas.length
    ? problemas.map((p) => `- ${neutralizar(p)}`).join("\n")
    : "- La respuesta no quedó respaldada por los resultados de las tools.";
  return `<revision_interna>\nUna revisión automática encontró estos problemas en tu respuesta anterior:\n${lista}\n</revision_interna>\nEscribe de nuevo la respuesta completa para la persona, corrigiendo esos problemas y usando solo datos de los resultados de las tools. No menciones esta revisión.`;
}
