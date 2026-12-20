import { Hono } from "hono";
import { z } from "zod";
import { ErrorBase } from "../datos/supabase.js";
import { fallo } from "../lib/resultado.js";
import { MAX_PREGUNTA, respuestaRag } from "./responder.js";
import type { PreguntarGuia } from "./servicio.js";

export const peticionRag = z.object({ pregunta: z.string().trim().min(3).max(MAX_PREGUNTA) });

const NO_DISPONIBLE =
  "La guía no está disponible en este momento. Inténtalo de nuevo en un minuto.";

export function rutaRag(preguntar: PreguntarGuia): Hono {
  const app = new Hono();

  app.post("/ask", async (c) => {
    const cuerpo = peticionRag.safeParse(await c.req.json().catch(() => null));
    if (!cuerpo.success) {
      return c.json(
        fallo("parametros_invalidos", `Escribe una pregunta de 3 a ${MAX_PREGUNTA} caracteres.`),
        400,
      );
    }
    const inicio = Date.now();
    let r;
    try {
      r = await preguntar(cuerpo.data.pregunta);
    } catch (err) {
      // Base o prompts no disponibles. Solo el tipo de error, nunca el detalle.
      console.error(
        JSON.stringify({
          evento: "error_rag",
          tipo: err instanceof Error ? err.name : "desconocido",
          // Código SQLSTATE o "no_configurado": nunca el mensaje ni la consulta.
          ...(err instanceof ErrorBase ? { codigo: err.codigo, http: err.estadoHttp } : {}),
        }),
      );
      return c.json(fallo("servicio_no_disponible", NO_DISPONIBLE), 503);
    }
    // Log sin el texto de la pregunta (puede traer datos personales; regla 6).
    console.log(
      JSON.stringify({
        evento: "rag_ask",
        ok: r.ok,
        ...(r.ok
          ? { modo: r.modo, cache: r.cache, citas: r.datos.citas.map((x) => x.slug) }
          : { fallo: r.fallo }),
        latencia_ms: Date.now() - inicio,
      }),
    );
    c.header("Cache-Control", "no-store");
    if (r.ok) return c.json(respuestaRag.parse(r.datos));
    if (r.fallo === "rechazado") {
      return c.json(fallo("rechazado", "No puedo responder esa pregunta."), 422);
    }
    return c.json(fallo("servicio_no_disponible", NO_DISPONIBLE), 503);
  });

  return app;
}
