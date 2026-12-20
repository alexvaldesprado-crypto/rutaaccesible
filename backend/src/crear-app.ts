import { Hono } from "hono";
import { verificadorSupabase, type VerificarToken } from "./auth/jwt.js";
import { restSupabase, rpcSupabase } from "./datos/supabase.js";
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
import { crearLlm, parsearConSdk } from "./llm/llm.js";
import { cacheUpstash } from "./rag/cache.js";
import { rutaRag } from "./rag/ruta.js";
import { crearServicioRag, type PreguntarGuia } from "./rag/servicio.js";
import { embeberConVoyage } from "./rag/voyage.js";
import { repositorioReportesSupabase, type RepositorioReportes } from "./reportes/repositorio.js";
import { rutaReportes } from "./reportes/ruta.js";

export interface Dependencias {
  checks: ChecksSalud;
  estacionamientos: RepositorioEstacionamientos;
  /** 20 req/min por IP en endpoints públicos (spec.md §6). */
  limitePublico: Limitador;
  reportes: RepositorioReportes;
  verificarToken: VerificarToken;
  /** 10 reportes/hora por usuario (spec.md §6). */
  limiteReportes: Limitador;
  /** POST /api/rag/ask: búsqueda híbrida + respuesta con citas. */
  preguntarGuia: PreguntarGuia;
}

export function dependenciasReales(): Dependencias {
  return {
    checks: checksReales(),
    estacionamientos: repositorioSupabase(rpcSupabase()),
    limitePublico: limitadorUpstash("publico", 20, "1 m"),
    reportes: repositorioReportesSupabase(restSupabase()),
    verificarToken: verificadorSupabase(),
    limiteReportes: limitadorUpstash("reportes", 10, "1 h"),
    preguntarGuia: crearServicioRag({
      // En una petición no se espera minutos por Voyage: 2 intentos y luego solo texto.
      embeber: embeberConVoyage(undefined, { intentos: 2, baseMs: 300, timeoutMs: 5_000 }),
      rpc: rpcSupabase(),
      cache: cacheUpstash(),
      llm: crearLlm({ parsear: parsearConSdk() }),
    }),
  };
}

export function crearApp(deps: Dependencias = dependenciasReales()): Hono {
  const app = new Hono().basePath("/api");

  app.route("/health", rutaSalud(deps.checks));

  // En Hono "/x/*" también calza "/x": un solo middleware cubre lista y detalle (antes contaba doble).
  app.use("/estacionamientos/*", limitePorIp(deps.limitePublico));
  app.route("/estacionamientos", rutaEstacionamientos(deps.estacionamientos));

  app.use("/rag/*", limitePorIp(deps.limitePublico));
  app.route("/rag", rutaRag(deps.preguntarGuia));

  app.route("/reportes", rutaReportes(deps.reportes, deps.verificarToken, deps.limiteReportes));

  app.notFound((c) => c.json(fallo("no_encontrado", "Ruta no encontrada"), 404));

  // Nunca se filtra el stack trace al cliente; solo se registra el tipo de error.
  app.onError((err, c) => {
    console.error(JSON.stringify({ evento: "error_no_controlado", nombre: err.name }));
    return c.json(fallo("error_interno", "Ocurrió un error inesperado"), 500);
  });

  return app;
}
