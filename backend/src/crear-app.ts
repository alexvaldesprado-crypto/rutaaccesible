import { Hono } from "hono";
import { rpcSupabase } from "./datos/supabase.js";
import {
  repositorioSupabase,
  type RepositorioEstacionamientos,
} from "./estacionamientos/repositorio.js";
import { rutaEstacionamientos } from "./estacionamientos/ruta.js";
import { checksReales, type ChecksSalud } from "./health/checks.js";
import { rutaSalud } from "./health/ruta.js";
import { limitadorUpstash, type Limitador } from "./limite/limitador.js";
import { limitePorIp } from "./limite/middleware.js";
import { fallo } from "./lib/resultado.js";

export interface Dependencias {
  checks: ChecksSalud;
  estacionamientos: RepositorioEstacionamientos;
  /** 20 req/min por IP en endpoints públicos (spec.md §6). */
  limitePublico: Limitador;
}

export function dependenciasReales(): Dependencias {
  return {
    checks: checksReales(),
    estacionamientos: repositorioSupabase(rpcSupabase()),
    limitePublico: limitadorUpstash("publico", 20, "1 m"),
  };
}

export function crearApp(deps: Dependencias = dependenciasReales()): Hono {
  const app = new Hono().basePath("/api");

  app.route("/health", rutaSalud(deps.checks));

  // En Hono "/x/*" también calza "/x": un solo middleware cubre lista y detalle (antes contaba doble).
  app.use("/estacionamientos/*", limitePorIp(deps.limitePublico));
  app.route("/estacionamientos", rutaEstacionamientos(deps.estacionamientos));

  app.notFound((c) => c.json(fallo("no_encontrado", "Ruta no encontrada"), 404));

  // Nunca se filtra el stack trace al cliente; solo se registra el tipo de error.
  app.onError((err, c) => {
    console.error(JSON.stringify({ evento: "error_no_controlado", nombre: err.name }));
    return c.json(fallo("error_interno", "Ocurrió un error inesperado"), 500);
  });

  return app;
}
