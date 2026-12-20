import { z } from "zod";
import { exito } from "../lib/resultado.js";
import { MAX_PREGUNTA } from "../rag/responder.js";
import type { Tool } from "./tipos.js";

const inputSchema = z.object({ pregunta: z.string().trim().min(3).max(MAX_PREGUNTA) });

const outputSchema = z.object({
  fragmentos: z.array(
    z.object({
      slug: z.string(),
      titulo: z.string(),
      seccion: z.string(),
      contenido: z.string(),
      fuente_url: z.url(),
    }),
  ),
});

export const consultarGuia: Tool<typeof inputSchema, typeof outputSchema> = {
  nombre: "consultar_guia",
  descripcion:
    "Busca en la guía de RutaAccesible (18 fichas: leyes, credencial de discapacidad, multas, ordenanzas de Santiago Centro, Providencia, Las Condes y Ñuñoa, accesibilidad, lugares y uso de la app) los 5 fragmentos más relevantes para una pregunta. Úsala para cualquier afirmación normativa y cita el slug de la ficha.",
  inputSchema,
  outputSchema,
  async ejecutar({ pregunta }, { deps }) {
    const { fragmentos } = await deps.guia(pregunta);
    return exito({
      fragmentos: fragmentos.map((f) => ({
        slug: f.slug,
        titulo: f.titulo,
        seccion: f.seccion,
        contenido: f.contenido,
        fuente_url: f.fuente_url,
      })),
    });
  },
};
