// Importación nombrada: la default se resuelve mal si el compilador toma los tipos CJS del SDK (build de Vercel).
import { Anthropic } from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { leerEnv } from "../config/env.js";
import { costoUsd, modeloPara, type Rol, type Uso } from "./modelos.js";

/** Límites del agente (CLAUDE.md regla 8). */
export const TIMEOUT_LLM_MS = 20_000;
export const REINTENTOS_LLM = 2;
// Haiku 5.5 razona por defecto y ese razonamiento cuenta dentro de max_tokens: con 512 el
// evaluador se truncaba en conversaciones largas (sin veredicto, el turno no entraba a la memoria).
export const MAX_TOKENS: Record<Rol, number> = {
  router: 1_024,
  respuesta: 2_048,
  evaluador: 2_048,
};

export type FalloLlm = "no_configurado" | "rechazado" | "truncado" | "invalido" | "no_disponible";
export type ResultadoLlm<T> = { ok: true; datos: T } | { ok: false; fallo: FalloLlm };

/** Lo mínimo del SDK que usamos: así los tests inyectan un doble sin red. */
export type ParsearMensaje = (
  params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming,
) => Promise<{
  model: string;
  stop_reason: string | null;
  usage: Uso;
  parsed_output?: unknown;
}>;

export function parsearConSdk(leer = leerEnv): ParsearMensaje | null {
  const apiKey = leer("ANTHROPIC_API_KEY");
  if (!apiKey) return null;
  // El SDK reintenta solo errores transitorios (408/409/429/5xx y de conexión) con backoff + jitter.
  const cliente = new Anthropic({ apiKey, timeout: TIMEOUT_LLM_MS, maxRetries: REINTENTOS_LLM });
  return (params) => cliente.beta.messages.parse(params);
}

export interface RegistroLlm {
  evento: "llm";
  etiqueta: string;
  rol: Rol;
  modelo: string;
  ok: boolean;
  stop_reason: string | null;
  tokens_entrada: number;
  tokens_salida: number;
  tokens_cache_lectura: number;
  latencia_ms: number;
  costo_usd: number | null;
  fallo?: FalloLlm;
}

export type Registrar = (r: RegistroLlm) => void;
const registrarEnConsola: Registrar = (r) => console.log(JSON.stringify(r));

export interface PeticionJson<S extends z.ZodType> {
  rol: Rol;
  /** Nombre corto para los logs, p. ej. "router" o "rag_respuesta". Sin datos del usuario. */
  etiqueta: string;
  sistema: string;
  mensajes: Anthropic.Beta.Messages.BetaMessageParam[];
  esquema: S;
  maxTokens?: number;
  esfuerzo?: "low" | "medium" | "high";
}

/**
 * Llamada con salida estructurada validada por Zod (router, respuesta del RAG, evaluador).
 * Nunca lanza: devuelve un fallo tipado y deja un log JSON con tokens, latencia y costo.
 */
export function crearLlm(deps: {
  parsear: ParsearMensaje | null;
  leer?: typeof leerEnv;
  registrar?: Registrar;
  ahora?: () => number;
}) {
  const leer = deps.leer ?? leerEnv;
  const registrar = deps.registrar ?? registrarEnConsola;
  const ahora = deps.ahora ?? Date.now;

  async function json<S extends z.ZodType>(p: PeticionJson<S>): Promise<ResultadoLlm<z.infer<S>>> {
    const modelo = modeloPara(p.rol, leer);
    const base = { evento: "llm" as const, etiqueta: p.etiqueta, rol: p.rol, modelo };
    if (!deps.parsear) return { ok: false, fallo: "no_configurado" };

    const inicio = ahora();
    try {
      const r = await deps.parsear({
        model: modelo,
        max_tokens: p.maxTokens ?? MAX_TOKENS[p.rol],
        system: p.sistema,
        messages: p.mensajes,
        output_config: { effort: p.esfuerzo ?? "low", format: betaZodOutputFormat(p.esquema) },
      });
      // Un rechazo de seguridad se acepta a la primera: sin reintento ni fallback a otro modelo.
      const fallo: FalloLlm | undefined =
        r.stop_reason === "refusal"
          ? "rechazado"
          : r.stop_reason === "max_tokens"
            ? "truncado"
            : undefined;
      const datos = fallo ? null : p.esquema.safeParse(r.parsed_output);
      const final: FalloLlm | undefined = fallo ?? (datos?.success ? undefined : "invalido");
      registrar({
        ...base,
        modelo: r.model,
        ok: !final,
        stop_reason: r.stop_reason,
        tokens_entrada: r.usage.input_tokens,
        tokens_salida: r.usage.output_tokens,
        tokens_cache_lectura: r.usage.cache_read_input_tokens ?? 0,
        latencia_ms: ahora() - inicio,
        costo_usd: costoUsd(r.model, r.usage),
        ...(final ? { fallo: final } : {}),
      });
      return final || !datos?.success
        ? { ok: false, fallo: final ?? "invalido" }
        : { ok: true, datos: datos.data };
    } catch (err) {
      // El helper de parse lanza AnthropicError (no APIError) si la salida no cumple el esquema
      // Zod, p. ej. un maxLength que el JSON Schema no impone: es salida inválida, no red caída.
      const fallo: FalloLlm = esSalidaInvalida(err) ? "invalido" : "no_disponible";
      registrar({
        ...base,
        ok: false,
        stop_reason: null,
        tokens_entrada: 0,
        tokens_salida: 0,
        tokens_cache_lectura: 0,
        latencia_ms: ahora() - inicio,
        costo_usd: null,
        fallo,
      });
      // Sin stack ni mensaje del proveedor hacia arriba: solo el tipo, para diagnóstico.
      console.error(
        JSON.stringify({
          evento: "error_llm",
          etiqueta: p.etiqueta,
          tipo:
            err instanceof Anthropic.APIError
              ? `api_${err.status ?? "sin_status"}`
              : fallo === "invalido"
                ? "salida_invalida"
                : "red",
        }),
      );
      return { ok: false, fallo };
    }
  }

  return { json };
}

export type Llm = ReturnType<typeof crearLlm>;

function esSalidaInvalida(err: unknown): boolean {
  return (
    err instanceof Anthropic.AnthropicError &&
    !(err instanceof Anthropic.APIError) &&
    err.message.startsWith("Failed to parse structured output")
  );
}
