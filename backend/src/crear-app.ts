import { Hono } from "hono";
import { checksReales, type ChecksSalud } from "./health/checks.js";
import { rutaSalud } from "./health/ruta.js";
import { fallo } from "./lib/resultado.js";

export interface Dependencias {
  checks: ChecksSalud;
}

export function crearApp(deps: Dependencias = { checks: checksReales() }): Hono {
  const app = new Hono().basePath("/api");

  app.route("/health", rutaSalud(deps.checks));

  app.notFound((c) => c.json(fallo("no_encontrado", "Ruta no encontrada"), 404));

  // Nunca se filtra el stack trace al cliente; solo se registra el tipo de error.
  app.onError((err, c) => {
    console.error(JSON.stringify({ evento: "error_no_controlado", nombre: err.name }));
    return c.json(fallo("error_interno", "Ocurrió un error inesperado"), 500);
  });

  return app;
}
