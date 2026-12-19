import { Hono, type Context } from "hono";
import { z } from "zod";
import { ErrorBase } from "../datos/supabase.js";
import { dentroDelAlcance } from "../dominio/alcance.js";
import { redondear } from "../lib/privacidad.js";
import { fallo } from "../lib/resultado.js";
import { consultaBusqueda, respuestaBusqueda } from "./esquemas.js";
import type { RepositorioEstacionamientos } from "./repositorio.js";

const MENSAJE_SIN_SERVICIO = "No pudimos consultar las plazas. Inténtalo de nuevo en un momento.";

export function rutaEstacionamientos(repo: RepositorioEstacionamientos): Hono {
  const app = new Hono();

  app.get("/", async (c) => {
    const q = consultaBusqueda.safeParse(c.req.query());
    if (!q.success) {
      return c.json(
        fallo("parametros_invalidos", "Revisa lat, lng, radio (1 a 3.000 m) y comuna."),
        400,
      );
    }
    const { lat, lng, radio, comuna } = q.data;
    if (!dentroDelAlcance(lat, lng)) {
      return c.json(
        fallo(
          "fuera_de_alcance",
          "Por ahora solo cubrimos Santiago Centro, Providencia, Las Condes y Ñuñoa.",
        ),
        400,
      );
    }
    try {
      const inicio = Date.now();
      const estacionamientos = await repo.buscar(q.data);
      // Log sin coordenadas exactas (regla 6): 3 decimales ≈ 100 m.
      console.log(
        JSON.stringify({
          evento: "buscar_estacionamientos",
          lat: redondear(lat),
          lng: redondear(lng),
          radio_m: radio,
          comuna: comuna ?? null,
          resultados: estacionamientos.length,
          latencia_ms: Date.now() - inicio,
        }),
      );
      c.header("Cache-Control", "no-store");
      return c.json(
        respuestaBusqueda.parse({
          estacionamientos,
          total: estacionamientos.length,
          radio_m: radio,
        }),
      );
    } catch (err) {
      return errorDeDatos(c, err);
    }
  });

  app.get("/:id", async (c) => {
    const id = z.guid().safeParse(c.req.param("id"));
    if (!id.success)
      return c.json(fallo("parametros_invalidos", "El identificador no es válido."), 400);
    try {
      const plaza = await repo.detalle(id.data);
      if (!plaza) return c.json(fallo("no_encontrado", "No encontramos esa plaza."), 404);
      c.header("Cache-Control", "no-store");
      return c.json(plaza);
    } catch (err) {
      return errorDeDatos(c, err);
    }
  });

  return app;
}

function errorDeDatos(c: Context, err: unknown) {
  const codigo =
    err instanceof ErrorBase ? err.codigo : err instanceof Error ? err.name : "desconocido";
  console.error(JSON.stringify({ evento: "error_datos", codigo }));
  if (err instanceof ErrorBase && err.codigo === "22023") {
    return c.json(fallo("parametros_invalidos", "Revisa los parámetros de la búsqueda."), 400);
  }
  return c.json(fallo("servicio_no_disponible", MENSAJE_SIN_SERVICIO), 503);
}
