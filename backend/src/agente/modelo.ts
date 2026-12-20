// Importación nombrada: la default se resuelve mal en el build de Vercel (ver llm/llm.ts).
import { Anthropic } from "@anthropic-ai/sdk";
import { leerEnv } from "../config/env.js";
import { REINTENTOS_LLM, TIMEOUT_LLM_MS } from "../llm/llm.js";

/**
 * Una llamada en streaming al modelo de respuesta: entrega cada delta de texto a `alTexto` y
 * devuelve el mensaje completo. Es lo único del SDK que usa el bucle, así los tests no tocan la red.
 */
export type TransmitirMensaje = (
  params: Anthropic.MessageCreateParamsNonStreaming,
  alTexto: (delta: string) => void,
) => Promise<Anthropic.Message>;

export function transmitirConSdk(leer = leerEnv): TransmitirMensaje | null {
  const apiKey = leer("ANTHROPIC_API_KEY");
  if (!apiKey) return null;
  // Timeout de 20 s por llamada (regla 8); el SDK reintenta solo 408/409/429/5xx con backoff.
  const cliente = new Anthropic({ apiKey, timeout: TIMEOUT_LLM_MS, maxRetries: REINTENTOS_LLM });
  return async (params, alTexto) => {
    const stream = cliente.messages.stream(params);
    stream.on("text", alTexto);
    return stream.finalMessage();
  };
}
