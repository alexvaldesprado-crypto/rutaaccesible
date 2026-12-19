import { Hono } from "hono";
import type { VerificarToken } from "../auth/jwt.js";
import { tokenBearer } from "../auth/jwt.js";
import type { Limitador } from "../limite/limitador.js";
import { hashCorto } from "../lib/privacidad.js";
import { fallo } from "../lib/resultado.js";
import { nuevoReporte, reportePublico } from "./esquemas.js";
import type { RepositorioReportes } from "./repositorio.js";

export function rutaReportes(
  repo: RepositorioReportes,
  verificar: VerificarToken,
  limite: Limitador,
): Hono {
  return new Hono().post("/", async (c) => {
    const token = tokenBearer(c.req.header("authorization"));
    const usuario = token ? await verificar(token) : null;
    if (!usuario) {
      return c.json(fallo("no_autenticado", "Necesitas una sesión para reportar."), 401);
    }

    // 10 reportes por hora por usuario (spec.md §6); el id va hasheado a Redis.
    const r = await limite(`usuario:${hashCorto(usuario.id)}`);
    if (!r.permitido) {
      const segundos = Math.max(1, Math.ceil((r.reinicioMs - Date.now()) / 1_000));
      c.header("Retry-After", String(segundos));
      return c.json(
        fallo(
          "demasiadas_solicitudes",
          "Llegaste al máximo de reportes por hora. Gracias por ayudar.",
        ),
        429,
      );
    }

    const cuerpo = nuevoReporte.safeParse(await c.req.json().catch(() => null));
    if (!cuerpo.success) {
      return c.json(
        fallo("parametros_invalidos", "Revisa la plaza, el estado y la clave de idempotencia."),
        400,
      );
    }

    try {
      const res = await repo.crear(usuario.id, cuerpo.data);
      switch (res.tipo) {
        case "creado":
        case "repetido":
          console.log(
            JSON.stringify({
              evento: res.tipo === "creado" ? "reporte_creado" : "reporte_repetido",
              usuario_hash: hashCorto(usuario.id),
              anonimo: usuario.anonimo,
              estado: res.reporte.estado,
            }),
          );
          return c.json(reportePublico.parse(res.reporte), res.tipo === "creado" ? 201 : 200);
        case "plaza_inexistente":
          return c.json(fallo("no_encontrado", "No encontramos esa plaza."), 404);
        case "conflicto":
          return c.json(
            fallo("conflicto", "Esa clave de idempotencia ya se usó para otro reporte."),
            409,
          );
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          evento: "error_reporte",
          nombre: err instanceof Error ? err.name : "desconocido",
        }),
      );
      return c.json(
        fallo("servicio_no_disponible", "No pudimos guardar tu reporte. Inténtalo de nuevo."),
        503,
      );
    }
  });
}
