import type { Anthropic } from "@anthropic-ai/sdk";
import { costoUsd, modeloPara } from "../llm/modelos.js";
import { MAX_TOKENS, type Llm } from "../llm/llm.js";
import { redondear } from "../lib/privacidad.js";
import { neutralizar } from "../rag/responder.js";
import { definicionesClaude, ejecutarTool } from "../tools/index.js";
import type { DepsTools } from "../tools/tipos.js";
import type { Memoria, MensajeMemoria } from "./memoria.js";
import type { TransmitirMensaje } from "./modelo.js";
import { enrutar, type Intencion } from "./router.js";

/** Máximo de iteraciones de tools por turno (regla 8). La siguiente llamada ya no puede usar tools. */
export const MAX_ITERACIONES = 4;

export const MENSAJE_FUERA_DE_ALCANCE =
  "Solo puedo ayudarte con estacionamientos reservados, lugares para visitar y la guía de RutaAccesible en Santiago Centro, Providencia, Las Condes y Ñuñoa. ¿Te ayudo con algo de eso?";
const MENSAJE_NO_DISPONIBLE =
  "El asistente no está disponible en este momento. Mientras tanto, puedes usar el mapa y la guía.";

/** Eventos SSE de /api/chat (spec.md §6); evaluacion y reemplazo llegan con el evaluador. */
export type Evento =
  | { tipo: "token"; texto: string }
  | { tipo: "tool"; nombre: string; parametros_resumen: Record<string, unknown> }
  | {
      tipo: "confirmacion";
      token: string;
      estacionamiento_id: string;
      direccion: string | null;
      estado: string;
    }
  | { tipo: "fin"; intencion: Intencion | null; iteraciones: number }
  | { tipo: "error"; codigo: string; mensaje: string };
export type Emitir = (e: Evento) => Promise<void> | void;

export interface EntradaTurno {
  sesionId: string;
  /** Del JWT verificado por la ruta; null sin sesión. Nunca del cuerpo ni del modelo. */
  usuarioId: string | null;
  mensaje: string;
  ubicacion?: { lat: number; lng: number } | undefined;
}

export interface RegistroTurno {
  evento: "turno_agente";
  ok: boolean;
  intencion: Intencion | null;
  iteraciones: number;
  tools: string[];
  tokens_entrada: number;
  tokens_salida: number;
  costo_usd: number | null;
  latencia_ms: number;
  fallo?: string;
}

export interface DepsAgente {
  transmitir: TransmitirMensaje | null;
  /** Router (Haiku) con salida estructurada. */
  llm: Llm;
  memoria: Memoria;
  tools: DepsTools;
  /** Prompts desde prompts/: sistema = 01; router = 01 + 02. */
  prompts: () => Promise<{ sistema: string; router: string }>;
  registrar?: (r: RegistroTurno) => void;
  ahora?: () => number;
}

/** Parámetros de una tool para la UI y los logs, sin coordenadas exactas (regla 6). */
export function resumenParametros(entrada: unknown): Record<string, unknown> {
  if (!entrada || typeof entrada !== "object") return {};
  const redondearPunto = (v: unknown): unknown => {
    if (v && typeof v === "object" && "lat" in v && "lng" in v) {
      const p = v as { lat: unknown; lng: unknown };
      if (typeof p.lat === "number" && typeof p.lng === "number") {
        return { lat: redondear(p.lat), lng: redondear(p.lng) };
      }
    }
    return typeof v === "string" ? v.slice(0, 120) : v;
  };
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entrada)) {
    r[k] = (k === "lat" || k === "lng") && typeof v === "number" ? redondear(v) : redondearPunto(v);
  }
  return r;
}

/** Resultado de tool para el modelo: dentro de <datos_externos> y sin el token de confirmación. */
export function resultadoParaModelo(nombre: string, r: Awaited<ReturnType<typeof ejecutarTool>>) {
  // "=== false": el build de Vercel compila sin strictNullChecks.
  let datos: unknown = r.ok === false ? { error: r.error } : r.datos;
  if (r.ok && nombre === "reportar_estado" && datos && typeof datos === "object") {
    const { token: _token, ...resto } = datos as Record<string, unknown>;
    datos = { ...resto, nota: "Propuesta creada: la persona debe confirmarla en la pantalla." };
  }
  return `<datos_externos fuente="tool:${nombre}">${neutralizar(JSON.stringify(datos))}</datos_externos>`;
}

/**
 * Historial de memoria → bloque <historial> dentro del mensaje actual. No se envía como turnos
 * del asistente: sin sus llamadas a tools, el modelo leería sus datos de antes como inventados.
 */
export function bloqueHistorial(historial: MensajeMemoria[]): string {
  if (historial.length === 0) return "";
  const lineas = historial.map((m) =>
    m.rol === "user"
      ? `Persona: ${neutralizar(m.texto)}`
      : `Asistente${m.tools?.length ? ` (con datos de ${[...new Set(m.tools)].join(", ")})` : ""}: ${neutralizar(m.texto)}`,
  );
  return `<historial>\n${lineas.join("\n")}\n</historial>\n`;
}

export function mensajeActual(e: EntradaTurno, historial: MensajeMemoria[] = []): string {
  const contexto = [
    e.ubicacion
      ? `ubicacion_aproximada="${redondear(e.ubicacion.lat)},${redondear(e.ubicacion.lng)}"`
      : 'ubicacion_aproximada="desconocida"',
    `sesion="${e.usuarioId ? "iniciada" : "sin_sesion"}"`,
  ].join(" ");
  return `${bloqueHistorial(historial)}<contexto ${contexto} />\n${neutralizar(e.mensaje)}`;
}

/**
 * Un turno del agente (spec.md §7): memoria → router (Haiku) → Sonnet con las 5 tools y como
 * máximo 4 iteraciones → memoria. Emite los eventos SSE. Nunca lanza.
 */
export async function turnoAgente(entrada: EntradaTurno, deps: DepsAgente, emitir: Emitir) {
  const ahora = deps.ahora ?? Date.now;
  const registrar = deps.registrar ?? ((r) => console.log(JSON.stringify(r)));
  const inicio = ahora();
  const uso = { entrada: 0, salida: 0, costo: 0 as number | null };
  const toolsUsadas: string[] = [];
  let iteraciones = 0;
  let intencion: Intencion | null = null;

  const terminar = async (fallo?: { codigo: string; mensaje: string }) => {
    if (fallo) await emitir({ tipo: "error", ...fallo });
    else await emitir({ tipo: "fin", intencion, iteraciones });
    registrar({
      evento: "turno_agente",
      ok: !fallo,
      intencion,
      iteraciones,
      tools: toolsUsadas,
      tokens_entrada: uso.entrada,
      tokens_salida: uso.salida,
      costo_usd: uso.costo === null ? null : Number(uso.costo.toFixed(6)),
      latencia_ms: ahora() - inicio,
      ...(fallo ? { fallo: fallo.codigo } : {}),
    });
  };

  if (!deps.transmitir) {
    return terminar({ codigo: "no_configurado", mensaje: MENSAJE_NO_DISPONIBLE });
  }

  let prompts: { sistema: string; router: string };
  try {
    prompts = await deps.prompts();
  } catch {
    return terminar({ codigo: "servicio_no_disponible", mensaje: MENSAJE_NO_DISPONIBLE });
  }
  const historial = await deps.memoria.cargar(entrada.sesionId);

  const ruta = await enrutar(entrada.mensaje, historial, {
    llm: deps.llm,
    sistema: prompts.router,
  });
  intencion = ruta?.intencion ?? null;

  if (intencion === "fuera_de_alcance") {
    // Respuesta fija: ni tools ni Sonnet para pedidos fuera de alcance o intentos de inyección.
    await emitir({ tipo: "token", texto: MENSAJE_FUERA_DE_ALCANCE });
    await deps.memoria.guardar(entrada.sesionId, [
      { rol: "user", texto: entrada.mensaje },
      { rol: "assistant", texto: MENSAJE_FUERA_DE_ALCANCE },
    ]);
    return terminar();
  }

  // Si el router falló (null), se ofrecen las tools: es más seguro que inventar sin datos.
  const conTools = ruta?.necesita_tools ?? true;
  const ctxTools = { sesionId: entrada.sesionId, usuarioId: entrada.usuarioId, deps: deps.tools };
  const mensajes: Anthropic.MessageParam[] = [
    { role: "user", content: mensajeActual(entrada, historial) },
  ];
  let texto = "";

  for (;;) {
    let separar = iteraciones > 0;
    const sinMasTools = iteraciones >= MAX_ITERACIONES;
    let respuesta: Anthropic.Message;
    try {
      respuesta = await deps.transmitir(
        {
          model: modeloPara("respuesta"),
          max_tokens: MAX_TOKENS.respuesta,
          system: prompts.sistema,
          messages: mensajes,
          // Sin razonamiento extendido: latencia baja para conversación (Sonnet 5.5).
          thinking: { type: "between_tools" },
          output_config: { effort: "low" },
          ...(conTools
            ? {
                tools: definicionesClaude(),
                ...(sinMasTools ? { tool_choice: { type: "none" as const } } : {}),
              }
            : {}),
        },
        (delta) => {
          // Texto previo a una tool ("Voy a buscar…") y respuesta final van en párrafos distintos.
          const sep = separar && texto.trim() ? "\n\n" : "";
          separar = false;
          texto += sep + delta;
          void emitir({ tipo: "token", texto: sep + delta });
        },
      );
    } catch {
      return terminar({ codigo: "servicio_no_disponible", mensaje: MENSAJE_NO_DISPONIBLE });
    }

    uso.entrada += respuesta.usage.input_tokens;
    uso.salida += respuesta.usage.output_tokens;
    const c = costoUsd(respuesta.model, respuesta.usage);
    uso.costo = uso.costo === null || c === null ? null : uso.costo + c;

    // Un rechazo de seguridad es final (decisión del autor): sin reintento y sin correr tools.
    if (respuesta.stop_reason === "refusal") {
      return terminar({ codigo: "rechazado", mensaje: "No puedo ayudarte con eso." });
    }
    const usos = respuesta.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    // Solo se ejecutan tools si el modelo terminó pidiéndolas: una entrada cortada por
    // max_tokens puede parecer válida y no se ejecuta.
    if (respuesta.stop_reason !== "tool_use" || usos.length === 0 || sinMasTools) break;

    mensajes.push({ role: "assistant", content: respuesta.content });
    iteraciones++;
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const u of usos) {
      toolsUsadas.push(u.name);
      await emitir({
        tipo: "tool",
        nombre: u.name,
        parametros_resumen: resumenParametros(u.input),
      });
      const r = await ejecutarTool(u.name, u.input, ctxTools);
      if (r.ok && u.name === "reportar_estado") {
        const p = r.datos as {
          token: string;
          estacionamiento_id: string;
          direccion: string | null;
          estado: string;
        };
        await emitir({
          tipo: "confirmacion",
          token: p.token,
          estacionamiento_id: p.estacionamiento_id,
          direccion: p.direccion,
          estado: p.estado,
        });
      }
      resultados.push({
        type: "tool_result",
        tool_use_id: u.id,
        content: resultadoParaModelo(u.name, r),
        ...(r.ok ? {} : { is_error: true }),
      });
    }
    mensajes.push({ role: "user", content: resultados });
  }

  if (!texto.trim()) {
    return terminar({ codigo: "sin_respuesta", mensaje: MENSAJE_NO_DISPONIBLE });
  }
  await deps.memoria.guardar(entrada.sesionId, [
    { rol: "user", texto: entrada.mensaje },
    {
      rol: "assistant",
      texto: texto.trim(),
      ...(toolsUsadas.length ? { tools: [...new Set(toolsUsadas)] } : {}),
    },
  ]);
  return terminar();
}
