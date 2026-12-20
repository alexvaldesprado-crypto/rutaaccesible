import { Hono } from "hono";
import { ErrorBase } from "../datos/supabase.js";
import { fallo } from "../lib/resultado.js";
import type { RepositorioMetro } from "./repositorio.js";

/**
 * GET /api/metro: red completa del Metro (nombre, líneas y ubicación de cada estación).
 * Cambia muy poco (se recarga a mano con seed:metro): caché de 1 h en el navegador y 1 día en la CDN.
 */
export function rutaMetro(repo: RepositorioMetro): Hono {
  const app = new Hono();
  app.get("/", async (c) => {
    try {
      const estaciones = await repo.listar();
      c.header("Cache-Control", "public, max-age=3600, s-maxage=86400");
      return c.json({ estaciones, total: estaciones.length, fuente: "openstreetmap" });
    } catch (err) {
      const codigo = err instanceof ErrorBase ? err.codigo : "desconocido";
      console.error(JSON.stringify({ evento: "error_datos", ruta: "metro", codigo }));
      return c.json(
        fallo("servicio_no_disponible", "No pudimos cargar las estaciones de Metro."),
        503,
      );
    }
  });
  return app;
}
