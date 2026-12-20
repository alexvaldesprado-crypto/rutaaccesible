import type { Llm } from "../llm/llm.js";
import { cargarPrompt } from "../prompts/cargar.js";
import type { DepsTools } from "../tools/tipos.js";
import type { Memoria } from "./memoria.js";
import type { TransmitirMensaje } from "./modelo.js";
import type { EjecutarTurno } from "./ruta-chat.js";
import { turnoAgente, type PromptsAgente } from "./turno.js";

/** Prompts del agente desde prompts/: sistema = 01; router = 01 + 02; evaluador = 06 (spec.md §7). */
export async function promptsAgente(): Promise<PromptsAgente> {
  const [sistema, router, evaluador] = await Promise.all([
    cargarPrompt("01_system"),
    cargarPrompt("02_especificacion"),
    cargarPrompt("06_evaluacion"),
  ]);
  return {
    sistema: sistema.cuerpo,
    router: `${sistema.cuerpo}\n\n${router.cuerpo}`,
    evaluador: evaluador.cuerpo,
  };
}

export function crearAgente(deps: {
  transmitir: TransmitirMensaje | null;
  llm: Llm;
  memoria: Memoria;
  tools: DepsTools;
  cargarPrompts?: () => Promise<PromptsAgente>;
}): EjecutarTurno {
  // Una lectura de prompts por instancia; si falla, se reintenta en el siguiente turno.
  let prompts: Promise<PromptsAgente> | null = null;
  const obtener = () => {
    prompts ??= (deps.cargarPrompts ?? promptsAgente)().catch((err: unknown) => {
      prompts = null;
      throw err;
    });
    return prompts;
  };
  return (entrada, emitir) =>
    turnoAgente(
      entrada,
      {
        transmitir: deps.transmitir,
        llm: deps.llm,
        memoria: deps.memoria,
        tools: deps.tools,
        prompts: obtener,
      },
      emitir,
    );
}
