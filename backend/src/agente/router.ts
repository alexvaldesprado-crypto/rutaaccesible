import { z } from "zod";
import type { Llm } from "../llm/llm.js";
import type { MensajeMemoria } from "./memoria.js";
import { neutralizar } from "../rag/responder.js";

export const INTENCIONES = [
  "estacionamiento",
  "lugar",
  "bencina",
  "trafico",
  "guia",
  "reporte",
  "charla",
  "fuera_de_alcance",
] as const;
export type Intencion = (typeof INTENCIONES)[number];

/** esquema_salida de prompts/02_especificacion.md. */
export const salidaRouter = z.object({
  intencion: z.enum(INTENCIONES),
  necesita_tools: z.boolean(),
});
export type SalidaRouter = z.infer<typeof salidaRouter>;

/** Historial corto para resolver referencias ("repórtalo"); el router no necesita más. */
const HISTORIAL_ROUTER = 6;

/** Haiku clasifica el último mensaje. Si falla, null: el turno sigue con tools (lo seguro). */
export async function enrutar(
  mensaje: string,
  historial: MensajeMemoria[],
  deps: { llm: Llm; sistema: string },
): Promise<SalidaRouter | null> {
  const previos = historial
    .slice(-HISTORIAL_ROUTER)
    .map(
      (m) => `${m.rol === "user" ? "Persona" : "Asistente"}: ${neutralizar(m.texto).slice(0, 300)}`,
    )
    .join("\n");
  const r = await deps.llm.json({
    rol: "router",
    etiqueta: "router",
    sistema: deps.sistema,
    mensajes: [
      {
        role: "user",
        content: `${previos ? `<historial>\n${previos}\n</historial>\n` : ""}<mensaje>${neutralizar(mensaje)}</mensaje>`,
      },
    ],
    esquema: salidaRouter,
  });
  return r.ok ? r.datos : null;
}
