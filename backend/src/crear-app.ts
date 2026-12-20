import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { leerEnv } from "./config/env.js";
import { memoriaUpstash } from "./agente/memoria.js";
import { transmitirConSdk } from "./agente/modelo.js";
import {
  propuestasEnMemoria,
  propuestasUpstash,
  type AlmacenPropuestas,
} from "./agente/propuestas.js";
import { rutaChat, type EjecutarTurno } from "./agente/ruta-chat.js";
import { rutaConfirmar } from "./agente/ruta-confirmar.js";
import { crearAgente } from "./agente/servicio.js";
import { cacheJsonUpstash } from "./lib/cache-json.js";
import { rutaGuia, type DepsGuia } from "./guia/ruta.js";
import { lugaresSupabase } from "./lugares/repositorio.js";
import { metroSupabase, type RepositorioMetro } from "./metro/repositorio.js";
import { rutaMetro } from "./metro/ruta.js";
import { buscarFragmentos } from "./rag/buscar.js";
import { rutaOsrm } from "./tools/osrm.js";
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
  /** POST /api/chat: un turno del agente con streaming. */
  turnoChat: EjecutarTurno;
  /** Propuestas de reporte del agente (Redis, token de un uso). */
  propuestas: AlmacenPropuestas;
  /** 10 mensajes/min y 100/día por sesión en /api/chat (spec.md §6). */
  limiteChatMinuto: Limitador;
  limiteChatDia: Limitador;
  /** Estaciones del Metro de Santiago (OSM precargado). */
  metro: RepositorioMetro;
  /** Guía local: lugares, bencineras y tráfico (spec.md §4.3). */
  guia: DepsGuia;
}

export function dependenciasReales(): Dependencias {
  const rpc = rpcSupabase();
  const estacionamientos = repositorioSupabase(rpc);
  const metro = metroSupabase(rpc);
  const lugares = lugaresSupabase(rpc);
  const ruta = rutaOsrm(cacheJsonUpstash("ruta"));
  const llm = crearLlm({ parsear: parsearConSdk() });
  const embeber = embeberConVoyage(undefined, { intentos: 2, baseMs: 300, timeoutMs: 5_000 });
  const cacheEmb = cacheUpstash();
  // Sin Upstash fuera de Vercel (npm run dev, un solo proceso) las propuestas viven en memoria;
  // en Vercel sin Upstash fallan cerradas: nunca hay reporte sin token verificable.
  const propuestas =
    leerEnv("UPSTASH_REDIS_REST_URL") || leerEnv("VERCEL")
      ? propuestasUpstash()
      : propuestasEnMemoria();
  return {
    checks: checksReales(),
    estacionamientos,
    limitePublico: limitadorUpstash("publico", 20, "1 m"),
    reportes: repositorioReportesSupabase(restSupabase()),
    verificarToken: verificadorSupabase(),
    limiteReportes: limitadorUpstash("reportes", 10, "1 h"),
    // En una petición no se espera minutos por Voyage: 2 intentos y luego solo texto.
    preguntarGuia: crearServicioRag({ embeber, rpc, cache: cacheEmb, llm }),
    turnoChat: crearAgente({
      transmitir: transmitirConSdk(),
      llm,
      memoria: memoriaUpstash(),
      tools: {
        estacionamientos,
        lugares,
        metro,
        ruta,
        guia: (pregunta) => buscarFragmentos(pregunta, { embeber, rpc, cache: cacheEmb }),
        propuestas,
      },
    }),
    propuestas,
    limiteChatMinuto: limitadorUpstash("chat-min", 10, "1 m"),
    limiteChatDia: limitadorUpstash("chat-dia", 100, "24 h"),
    metro,
    guia: { lugares, ruta },
  };
}

export function crearApp(deps: Dependencias = dependenciasReales()): Hono {
  const app = new Hono().basePath("/api");

  // La API solo devuelve JSON (y SSE en /chat): CSP que no permite cargar nada, HSTS, nosniff y
  // sin incrustarse en marcos. La web la llama por el mismo origen (rewrite de Next).
  app.use(
    "*",
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      strictTransportSecurity: "max-age=63072000; includeSubDomains; preload",
      referrerPolicy: "strict-origin-when-cross-origin",
      xFrameOptions: "DENY",
      crossOriginResourcePolicy: "same-site",
      permissionsPolicy: { camera: [], microphone: [], geolocation: [] },
    }),
  );

  app.route("/health", rutaSalud(deps.checks));

  // En Hono "/x/*" también calza "/x": un solo middleware cubre lista y detalle (antes contaba doble).
  app.use("/estacionamientos/*", limitePorIp(deps.limitePublico));
  app.route("/estacionamientos", rutaEstacionamientos(deps.estacionamientos));

  app.use("/metro/*", limitePorIp(deps.limitePublico));
  app.route("/metro", rutaMetro(deps.metro));

  for (const p of ["/lugares", "/bencineras", "/trafico"])
    app.use(p, limitePorIp(deps.limitePublico));
  app.route("/", rutaGuia(deps.guia));

  app.use("/rag/*", limitePorIp(deps.limitePublico));
  app.route("/rag", rutaRag(deps.preguntarGuia));

  app.use("/chat/*", limitePorIp(deps.limitePublico));
  app.route(
    "/chat",
    rutaChat({
      turno: deps.turnoChat,
      verificar: deps.verificarToken,
      limiteMinuto: deps.limiteChatMinuto,
      limiteDia: deps.limiteChatDia,
    }),
  );
  app.route(
    "/agent/confirm",
    rutaConfirmar({
      propuestas: deps.propuestas,
      reportes: deps.reportes,
      verificar: deps.verificarToken,
      limiteReportes: deps.limiteReportes,
    }),
  );

  app.route("/reportes", rutaReportes(deps.reportes, deps.verificarToken, deps.limiteReportes));

  app.notFound((c) => c.json(fallo("no_encontrado", "Ruta no encontrada"), 404));

  // Nunca se filtra el stack trace al cliente; solo se registra el tipo de error.
  app.onError((err, c) => {
    console.error(JSON.stringify({ evento: "error_no_controlado", nombre: err.name }));
    return c.json(fallo("error_interno", "Ocurrió un error inesperado"), 500);
  });

  return app;
}
