import type { Anthropic } from "@anthropic-ai/sdk";
import { costoUsd, modeloPara } from "../llm/modelos.js";
import { MAX_TOKENS, type Llm } from "../llm/llm.js";
import { redondear } from "../lib/privacidad.js";
import { neutralizar } from "../rag/responder.js";
import { definicionesClaude, ejecutarTool } from "../tools/index.js";
import type { DepsTools } from "../tools/tipos.js";
import { evaluar, mensajeRegeneracion, type Veredicto } from "./evaluador.js";
import type { Memoria, MensajeMemoria } from "./memoria.js";
import { NOMBRE_ALCANCE } from "../dominio/alcance.js";
import type { TransmitirMensaje } from "./modelo.js";
import { enrutar, type Intencion } from "./router.js";

/** Máximo de iteraciones de tools por turno (regla 8). La siguiente llamada ya no puede usar tools. */
export const MAX_ITERACIONES = 4;

export const MENSAJE_FUERA_DE_ALCANCE = `Solo puedo ayudarte con estacionamientos reservados, lugares para visitar y la guía de RutaAccesible en ${NOMBRE_ALCANCE}. ¿Te ayudo con algo de eso?`;
/** Respuesta segura cuando la regeneración también reprueba (spec.md §7). */
export const MENSAJE_SEGURO = "No pude verificar esa información; revisa el mapa o la guía.";
const MENSAJE_NO_DISPONIBLE =
  "El asistente no está disponible en este momento. Mientras tanto, puedes usar el mapa y la guía.";

/**
 * Eventos SSE de /api/chat (spec.md §6). `evaluacion` llega tras el último token (aprobado null:
 * el evaluador no respondió); `reemplazo` trae la respuesta que sustituye a la transmitida.
 */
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
  | {
      tipo: "evaluacion";
      aprobado: boolean | null;
      puntaje: number | null;
      problemas: string[];
    }
  | { tipo: "reemplazo"; texto: string; motivo: "regenerada" | "segura" }
  | {
      tipo: "fin";
      intencion: Intencion | null;
      iteraciones: number;
      /** Fichas de la guía consultadas en el turno (una por slug), para mostrarlas como enlaces. */
      citas: Cita[];
    }
  | { tipo: "error"; codigo: string; mensaje: string };
export type Emitir = (e: Evento) => Promise<void> | void;

export interface Cita {
  slug: string;
  titulo: string;
  fuente_url: string;
}

/** Citas de un resultado de consultar_guia, sin repetir slugs ya vistos. */
export function citasDe(r: Awaited<ReturnType<typeof ejecutarTool>>, vistas: Cita[]): Cita[] {
  if (r.ok === false) return vistas;
  const d = r.datos as { fragmentos?: { slug: string; titulo: string; fuente_url: string }[] };
  const todas = [...vistas];
  for (const f of d.fragmentos ?? []) {
    if (!todas.some((c) => c.slug === f.slug)) {
      todas.push({ slug: f.slug, titulo: f.titulo, fuente_url: f.fuente_url });
    }
  }
  return todas;
}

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
  /** Tokens de entrada leídos de la caché de prompts (0,05 × el precio en Sonnet 5.5). */
  tokens_cache_lectura: number;
  tokens_cache_escritura: number;
  costo_usd: number | null;
  latencia_ms: number;
  /** null: sin evaluación (respuesta fija o evaluador caído). */
  aprobado: boolean | null;
  puntaje: number | null;
  resultado: "original" | "regenerada" | "segura" | "fija" | null;
  fallo?: string;
}

export interface PromptsAgente {
  sistema: string;
  router: string;
  evaluador: string;
}

export interface DepsAgente {
  transmitir: TransmitirMensaje | null;
  /** Router (Haiku) con salida estructurada. */
  llm: Llm;
  memoria: Memoria;
  tools: DepsTools;
  /** Prompts desde prompts/: sistema = 01; router = 01 + 02; evaluador = 06. */
  prompts: () => Promise<PromptsAgente>;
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

/**
 * Caché de prompts (ADR de costos): un breakpoint al final del system cubre tools + system
 * (~4 mil tokens fijos, el orden de render es tools → system → messages), y la caché automática
 * de nivel superior cubre la cola que crece dentro del turno (resultados de tools, regeneración).
 */
export function cacheSonnet(sistema: string) {
  return {
    system: [
      { type: "text" as const, text: sistema, cache_control: { type: "ephemeral" as const } },
    ],
    cache_control: { type: "ephemeral" as const },
  };
}

/**
 * Sin razonamiento extendido, para latencia baja en conversación. Cada modelo lo pide distinto:
 * Sonnet 5.5 rechaza `disabled` y usa `between_tools`; Haiku 5.5 no acepta `between_tools` y sí
 * `disabled` (con effort ≤ high). Otros modelos quedan con su razonamiento por defecto.
 */
export function sinRazonamiento(modelo: string) {
  const esfuerzo = { output_config: { effort: "low" as const } };
  if (modelo.startsWith("claude-sonnet-5-5"))
    return { thinking: { type: "between_tools" as const }, ...esfuerzo };
  if (modelo.startsWith("claude-haiku-5-5"))
    return { thinking: { type: "disabled" as const }, ...esfuerzo };
  return esfuerzo;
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
  // Solo la lista más reciente: es la que resuelve "el primero"; las viejas solo suman tokens.
  const conLista = historial.findLastIndex((m) => m.estacionamientos?.length);
  const lineas = historial.map((m, i) => {
    if (m.rol === "user") return `Persona: ${neutralizar(m.texto)}`;
    const notas = [
      ...(m.tools?.length ? [`con datos de ${[...new Set(m.tools)].join(", ")}`] : []),
      // Sin veredicto del evaluador: puede tener errores; no se trata como dato confirmado.
      ...(m.verificado === false
        ? ["respuesta no verificada: no la tomes como dato confirmado"]
        : []),
    ];
    const linea = `Asistente${notas.length ? ` (${notas.join("; ")})` : ""}: ${neutralizar(m.texto)}`;
    if (i !== conLista || !m.estacionamientos) return linea;
    // Las direcciones vienen de fuentes externas: van como datos, no como instrucciones (regla 5).
    const lista = m.estacionamientos
      .map((e, n) => `${n + 1}. id=${e.id} · ${e.direccion ?? "sin dirección"}`)
      .join("; ");
    return `${linea}\n<datos_externos fuente="historial:estacionamientos_mostrados">${neutralizar(lista)}</datos_externos>`;
  });
  return `<historial>\n${lineas.join("\n")}\n</historial>\n`;
}

/** Estacionamientos de la última búsqueda exitosa del turno, para la memoria. */
export function estacionamientosMostrados(
  r: Awaited<ReturnType<typeof ejecutarTool>>,
): MensajeMemoria["estacionamientos"] {
  if (r.ok === false) return undefined;
  type Item = { id: string; direccion: string | null };
  const d = r.datos as { estacionamientos?: Item[]; publicos?: Item[] };
  // Reservados primero, luego los de uso público: ambos se pueden reportar con "repórtalo".
  const lista = [...(d.estacionamientos ?? []), ...(d.publicos ?? [])]
    .slice(0, 13)
    .map((e) => ({ id: e.id, direccion: e.direccion }));
  return lista.length ? lista : undefined;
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
 * Un turno del agente (spec.md §7): memoria → router (Haiku) → Sonnet con las 6 tools y como
 * máximo 4 iteraciones → memoria. Emite los eventos SSE. Nunca lanza.
 */
export async function turnoAgente(entrada: EntradaTurno, deps: DepsAgente, emitir: Emitir) {
  const ahora = deps.ahora ?? Date.now;
  const registrar = deps.registrar ?? ((r) => console.log(JSON.stringify(r)));
  const inicio = ahora();
  const uso = { entrada: 0, salida: 0, lectura: 0, escritura: 0, costo: 0 as number | null };
  const toolsUsadas: string[] = [];
  let iteraciones = 0;
  let intencion: Intencion | null = null;
  let evaluacion: { aprobado: boolean | null; puntaje: number | null } = {
    aprobado: null,
    puntaje: null,
  };
  let resultado: RegistroTurno["resultado"] = null;
  let citas: Cita[] = [];

  const terminar = async (fallo?: { codigo: string; mensaje: string }) => {
    if (fallo) await emitir({ tipo: "error", ...fallo });
    // Sin citas si terminó en la respuesta segura: ya no afirma nada de esas fichas.
    else
      await emitir({
        tipo: "fin",
        intencion,
        iteraciones,
        citas: resultado === "segura" ? [] : citas,
      });
    registrar({
      evento: "turno_agente",
      ok: !fallo,
      intencion,
      iteraciones,
      tools: toolsUsadas,
      tokens_entrada: uso.entrada,
      tokens_salida: uso.salida,
      tokens_cache_lectura: uso.lectura,
      tokens_cache_escritura: uso.escritura,
      costo_usd: uso.costo === null ? null : Number(uso.costo.toFixed(6)),
      latencia_ms: ahora() - inicio,
      aprobado: evaluacion.aprobado,
      puntaje: evaluacion.puntaje,
      resultado,
      ...(fallo ? { fallo: fallo.codigo } : {}),
    });
  };

  if (!deps.transmitir) {
    return terminar({ codigo: "no_configurado", mensaje: MENSAJE_NO_DISPONIBLE });
  }

  let prompts: PromptsAgente;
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
    resultado = "fija";
    return terminar();
  }

  // Si el router falló (null), se ofrecen las tools: es más seguro que inventar sin datos.
  const conTools = ruta?.necesita_tools ?? true;
  const ctxTools = { sesionId: entrada.sesionId, usuarioId: entrada.usuarioId, deps: deps.tools };
  const mensajes: Anthropic.MessageParam[] = [
    { role: "user", content: mensajeActual(entrada, historial) },
  ];
  let texto = "";
  let ultima: Anthropic.Message | undefined;
  const datosTools: string[] = [];
  let propuestaCreada = false;
  let mostrados: MensajeMemoria["estacionamientos"];

  for (;;) {
    let separar = iteraciones > 0;
    const sinMasTools = iteraciones >= MAX_ITERACIONES;
    let respuesta: Anthropic.Message;
    try {
      respuesta = await deps.transmitir(
        {
          model: modeloPara("respuesta"),
          max_tokens: MAX_TOKENS.respuesta,
          ...cacheSonnet(prompts.sistema),
          messages: mensajes,
          ...sinRazonamiento(modeloPara("respuesta")),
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

    sumarUso(respuesta);
    ultima = respuesta;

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
      const paraModelo = resultadoParaModelo(u.name, r);
      datosTools.push(paraModelo);
      if (u.name === "buscar_estacionamientos")
        mostrados = estacionamientosMostrados(r) ?? mostrados;
      if (u.name === "consultar_guia") citas = citasDe(r, citas);
      if (r.ok && u.name === "reportar_estado") {
        propuestaCreada = true;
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
        content: paraModelo,
        ...(r.ok ? {} : { is_error: true }),
      });
    }
    mensajes.push({ role: "user", content: resultados });
  }

  if (!texto.trim() || !ultima) {
    return terminar({ codigo: "sin_respuesta", mensaje: MENSAJE_NO_DISPONIBLE });
  }

  // Paso 4 (spec.md §7): Haiku revisa la respuesta contra los resultados de las tools.
  const revisar = (respuestaTexto: string) =>
    evaluar(
      {
        pregunta: entrada.mensaje,
        historial: bloqueHistorial(historial),
        datosTools,
        respuesta: respuestaTexto,
        sesionIniciada: entrada.usuarioId !== null,
        propuestaCreada,
      },
      { llm: deps.llm, sistema: prompts.evaluador },
    );
  const emitirVeredicto = async (v: Veredicto | null) => {
    evaluacion = { aprobado: v?.aprobado ?? null, puntaje: v?.puntaje ?? null };
    await emitir({
      tipo: "evaluacion",
      aprobado: v?.aprobado ?? null,
      puntaje: v?.puntaje ?? null,
      problemas: v?.problemas ?? [],
    });
  };

  let final = texto.trim();
  const v1 = await revisar(final);
  await emitirVeredicto(v1);
  // Evaluador caído: la respuesta queda (fail-open, con aprobado null en el log) y entra a la
  // memoria marcada como no verificada; sin ella, "repórtalo" pierde la lista del turno anterior.
  // Un turno reprobado nunca entra.
  resultado = "original";

  if (v1 && !v1.aprobado) {
    // Una sola regeneración, sin tools ni streaming, con los problemas como retroalimentación.
    const regenerada = await regenerar(mensajes, ultima, v1.problemas, conTools);
    const v2 = regenerada ? await revisar(regenerada) : null;
    if (regenerada) await emitirVeredicto(v2);
    if (regenerada && v2?.aprobado) {
      final = regenerada;
      resultado = "regenerada";
    } else {
      final = MENSAJE_SEGURO;
      resultado = "segura";
      evaluacion = { aprobado: false, puntaje: v2?.puntaje ?? v1.puntaje };
    }
    await emitir({ tipo: "reemplazo", texto: final, motivo: resultado });
  }

  if (evaluacion.aprobado !== false) {
    await deps.memoria.guardar(entrada.sesionId, [
      { rol: "user", texto: entrada.mensaje },
      {
        rol: "assistant",
        texto: final,
        ...(toolsUsadas.length ? { tools: [...new Set(toolsUsadas)] } : {}),
        ...(mostrados ? { estacionamientos: mostrados } : {}),
        ...(evaluacion.aprobado === null ? { verificado: false as const } : {}),
      },
    ]);
  }
  return terminar();

  function sumarUso(m: Anthropic.Message) {
    uso.entrada += m.usage.input_tokens;
    uso.salida += m.usage.output_tokens;
    uso.lectura += m.usage.cache_read_input_tokens ?? 0;
    uso.escritura += m.usage.cache_creation_input_tokens ?? 0;
    const c = costoUsd(m.model, m.usage);
    uso.costo = uso.costo === null || c === null ? null : uso.costo + c;
  }

  async function regenerar(
    previos: Anthropic.MessageParam[],
    anterior: Anthropic.Message,
    problemas: string[],
    tools: boolean,
  ): Promise<string | null> {
    // Solo el texto de la respuesta anterior: un tool_use sin su resultado sería un 400.
    const textoAnterior = anterior.content.filter(
      (b): b is Anthropic.TextBlock => b.type === "text",
    );
    if (!deps.transmitir || textoAnterior.length === 0) return null;
    try {
      const r = await deps.transmitir(
        {
          model: modeloPara("respuesta"),
          max_tokens: MAX_TOKENS.respuesta,
          ...cacheSonnet(prompts.sistema),
          messages: [
            ...previos,
            { role: "assistant", content: textoAnterior },
            { role: "user", content: mensajeRegeneracion(problemas) },
          ],
          ...sinRazonamiento(modeloPara("respuesta")),
          // El historial puede traer tool_use: las tools van declaradas, pero no se pueden usar.
          ...(tools ? { tools: definicionesClaude(), tool_choice: { type: "none" as const } } : {}),
        },
        () => undefined,
      );
      sumarUso(r);
      if (r.stop_reason === "refusal") return null;
      const t = r.content
        .flatMap((b) => (b.type === "text" ? [b.text] : []))
        .join("")
        .trim();
      return t || null;
    } catch {
      return null;
    }
  }
}
