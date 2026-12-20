import { z } from "zod";
import { fallo, type Resultado } from "../lib/resultado.js";
import { buscarEstacionamientos } from "./buscar-estacionamientos.js";
import { buscarLugares } from "./buscar-lugares.js";
import { buscarMetro } from "./buscar-metro.js";
import { consultarGuia } from "./consultar-guia.js";
import { consultarTrafico } from "./consultar-trafico.js";
import { reportarEstado } from "./reportar-estado.js";
import type { ContextoTool, Tool } from "./tipos.js";

/** Las 6 tools del agente (spec.md §7). */
export const TOOLS = [
  buscarEstacionamientos,
  buscarLugares,
  buscarMetro,
  consultarTrafico,
  consultarGuia,
  reportarEstado,
] as const satisfies readonly Tool<z.ZodType, z.ZodType>[];

export type NombreTool = (typeof TOOLS)[number]["nombre"];

/** Definición para la API de Claude: nombre, descripción y JSON Schema generado desde Zod. */
export function definicionesClaude() {
  return TOOLS.map((t) => ({
    name: t.nombre,
    description: t.descripcion,
    input_schema: z.toJSONSchema(t.inputSchema, { io: "input" }) as {
      type: "object";
      [k: string]: unknown;
    },
  }));
}

export type Registrar = (r: object) => void;
const consola: Registrar = (r) => console.log(JSON.stringify(r));

/**
 * Ejecuta una tool pedida por el modelo: valida la entrada con Zod, ejecuta, valida la salida.
 * Nunca lanza ni filtra detalles internos; el log no lleva parámetros (pueden traer ubicación).
 */
export async function ejecutarTool(
  nombre: string,
  entrada: unknown,
  ctx: ContextoTool,
  registrar: Registrar = consola,
): Promise<Resultado<unknown>> {
  const inicio = Date.now();
  const tool: Tool<z.ZodType, z.ZodType> | undefined = TOOLS.find((t) => t.nombre === nombre);
  const fin = (r: Resultado<unknown>) => {
    registrar({
      evento: "tool",
      nombre: tool ? nombre : "desconocida",
      ok: r.ok,
      // "=== false": el build de Vercel compila sin strictNullChecks (ver rag/responder.ts).
      ...(r.ok === false ? { codigo: r.error.codigo } : {}),
      latencia_ms: Date.now() - inicio,
    });
    return r;
  };
  if (!tool) return fin(fallo("tool_desconocida", "Esa herramienta no existe."));
  const e = tool.inputSchema.safeParse(entrada);
  if (!e.success) {
    const campos = [...new Set(e.error.issues.map((i) => i.path.join(".") || "(entrada)"))];
    return fin(fallo("parametros_invalidos", `Revisa estos campos: ${campos.join(", ")}.`));
  }
  try {
    const r = await tool.ejecutar(e.data, ctx);
    if (!r.ok) return fin(r);
    const s = tool.outputSchema.safeParse(r.datos);
    return fin(
      s.success
        ? { ok: true, datos: s.data }
        : fallo("error_interno", "La herramienta devolvió datos inválidos."),
    );
  } catch {
    return fin(
      fallo(
        "servicio_no_disponible",
        "El servicio no respondió. Inténtalo de nuevo en un momento.",
      ),
    );
  }
}
