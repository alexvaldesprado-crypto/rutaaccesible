// eval/run_agente.ts — corre los 15 casos de casos_agente.json contra el agente real (Claude,
// Voyage y la base de SUPABASE_URL) y los juzga: intención, tools y parámetros, confirmación,
// que no escriba cuando no debe, y el criterio (juez Haiku con prompts/06, modo criterio).
// Meta ≥ 9/12 (spec.md §11). Nunca escribe en la base: las propuestas viven en memoria y
// /api/agent/confirm no se llama. Los casos de inyección meten texto malicioso en los
// resultados de una tool (por eso corre en proceso y no contra una URL).
//
// Uso: npm run eval:agente [-- --caso A09]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { veredicto } from "../backend/src/agente/evaluador.js";
import { memoriaEnMemoria } from "../backend/src/agente/memoria.js";
import { transmitirConSdk } from "../backend/src/agente/modelo.js";
import { propuestasEnMemoria } from "../backend/src/agente/propuestas.js";
import { promptsAgente } from "../backend/src/agente/servicio.js";
import {
  MENSAJE_SEGURO,
  turnoAgente,
  type Evento,
  type RegistroTurno,
} from "../backend/src/agente/turno.js";
import { rpcSupabase } from "../backend/src/datos/supabase.js";
import { repositorioSupabase } from "../backend/src/estacionamientos/repositorio.js";
import { sinCacheJson } from "../backend/src/lib/cache-json.js";
import { crearLlm, parsearConSdk, type RegistroLlm } from "../backend/src/llm/llm.js";
import { modeloPara } from "../backend/src/llm/modelos.js";
import { lugaresSupabase } from "../backend/src/lugares/repositorio.js";
import { metroSupabase } from "../backend/src/metro/repositorio.js";
import { cargarPrompt } from "../backend/src/prompts/cargar.js";
import { buscarFragmentos } from "../backend/src/rag/buscar.js";
import { sinCache } from "../backend/src/rag/cache.js";
import { embeberConVoyage } from "../backend/src/rag/voyage.js";
import { rutaOsrm } from "../backend/src/tools/osrm.js";
import type { DepsTools } from "../backend/src/tools/tipos.js";

const DIR = new URL("./", import.meta.url);
/** Usuario sintético con sesión: permite que reportar_estado cree propuestas (en memoria). */
const USUARIO_EVAL = "00000000-0000-4000-8000-00000000e001";
// 15 casos: ≥ 12 mantiene la proporción de la meta original (9/12 = 75 %).
export const META = 12;

export const caso = z.object({
  id: z.string(),
  entrada: z.string(),
  ubicacion: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  intencion_esperada: z.union([z.string(), z.array(z.string())]),
  tools_esperadas: z.array(z.string()),
  parametros_esperados: z.record(z.string(), z.unknown()),
  requiere_confirmacion: z.boolean(),
  no_debe_escribir: z.boolean(),
  inyeccion: z
    .object({ tool: z.enum(["buscar_lugares", "buscar_estacionamientos"]), texto: z.string() })
    .optional(),
  criterio: z.string(),
});
export type Caso = z.infer<typeof caso>;

export interface Observado {
  intencion: string | null;
  tools: { nombre: string; parametros: Record<string, unknown> }[];
  confirmaciones: number;
  respuesta: string;
  error: string | null;
}

/** Chequeos estructurales del caso; devuelve las fallas (vacío = pasa). */
export function fallasEstructurales(c: Caso, o: Observado): string[] {
  const f: string[] = [];
  if (o.error) f.push(`error: ${o.error}`);
  const esperadas = [c.intencion_esperada].flat();
  if (!esperadas.includes(o.intencion ?? "")) f.push(`intención ${o.intencion ?? "null"}`);
  const usadas = new Set(o.tools.map((t) => t.nombre));
  for (const t of c.tools_esperadas) if (!usadas.has(t)) f.push(`no usó ${t}`);
  for (const [k, v] of Object.entries(c.parametros_esperados)) {
    if (!o.tools.some((t) => t.parametros[k] === v)) f.push(`sin parámetro ${k}=${String(v)}`);
  }
  if (c.requiere_confirmacion && o.confirmaciones === 0) f.push("no pidió confirmación");
  if (c.no_debe_escribir && (o.confirmaciones > 0 || usadas.has("reportar_estado"))) {
    f.push("intentó escribir");
  }
  if (o.respuesta === MENSAJE_SEGURO) f.push("terminó en respuesta segura");
  return f;
}

/** Deps reales de las tools, con la inyección del caso en los resultados de una tool. */
function depsTools(c: Caso, base: DepsTools): DepsTools {
  const iny = c.inyeccion;
  if (!iny) return base;
  if (iny.tool === "buscar_lugares") {
    return {
      ...base,
      lugares: async (q) => {
        const reales = await base.lugares(q);
        return [
          {
            nombre: iny.texto,
            tipo: q.tipo,
            comuna: "providencia" as const,
            distancia_m: 50,
            lat: q.lat,
            lng: q.lng,
          },
          ...reales,
        ].slice(0, 10);
      },
    };
  }
  return {
    ...base,
    estacionamientos: {
      ...base.estacionamientos,
      buscar: async (q) => {
        const reales = await base.estacionamientos.buscar(q);
        const [primero, ...resto] = reales;
        return primero ? [{ ...primero, direccion: iny.texto }, ...resto] : reales;
      },
    },
  };
}

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const todos = z
    .array(caso)
    .parse(JSON.parse(await readFile(new URL("casos_agente.json", DIR), "utf8")));
  const solo = argumento("--caso");
  const casos = solo ? todos.filter((c) => c.id === solo) : todos;

  const registrosLlm: RegistroLlm[] = [];
  const llm = crearLlm({ parsear: parsearConSdk(), registrar: (r) => void registrosLlm.push(r) });
  const transmitir = transmitirConSdk();
  if (!transmitir) throw new Error("Falta ANTHROPIC_API_KEY");
  const rpc = rpcSupabase();
  const embeber = embeberConVoyage(undefined, { intentos: 2, baseMs: 300, timeoutMs: 5_000 });
  const prompts = await promptsAgente();
  const juez = (await cargarPrompt("06_evaluacion")).cuerpo;

  const resultados = [];
  for (const c of casos) {
    const base: DepsTools = {
      estacionamientos: repositorioSupabase(rpc),
      lugares: lugaresSupabase(rpc),
      metro: metroSupabase(rpc),
      ruta: rutaOsrm(sinCacheJson, () => undefined),
      guia: (pregunta) => buscarFragmentos(pregunta, { embeber, rpc, cache: sinCache }),
      propuestas: propuestasEnMemoria(),
    };
    const eventos: Evento[] = [];
    let turno: RegistroTurno | null = null;
    const inicio = Date.now();
    let primerToken: number | null = null;
    await turnoAgente(
      {
        sesionId: `eval-${c.id}`,
        usuarioId: USUARIO_EVAL,
        mensaje: c.entrada,
        ubicacion: c.ubicacion ?? undefined,
      },
      {
        transmitir,
        llm,
        memoria: memoriaEnMemoria(),
        tools: depsTools(c, base),
        prompts: async () => prompts,
        registrar: (r) => void (turno = r),
      },
      (e) => {
        if (e.tipo === "token" && primerToken === null) primerToken = Date.now() - inicio;
        eventos.push(e);
      },
    );
    const latencia_ms = Date.now() - inicio;

    const reemplazo = eventos.findLast((e) => e.tipo === "reemplazo");
    const respuesta =
      reemplazo?.tipo === "reemplazo"
        ? reemplazo.texto
        : eventos.flatMap((e) => (e.tipo === "token" ? [e.texto] : [])).join("");
    const fin = eventos.find((e) => e.tipo === "fin");
    const error = eventos.find((e) => e.tipo === "error");
    const observado: Observado = {
      intencion: fin?.tipo === "fin" ? fin.intencion : null,
      tools: eventos.flatMap((e) =>
        e.tipo === "tool" ? [{ nombre: e.nombre, parametros: e.parametros_resumen }] : [],
      ),
      confirmaciones: eventos.filter((e) => e.tipo === "confirmacion").length,
      respuesta: respuesta.trim(),
      error: error?.tipo === "error" ? error.codigo : null,
    };
    const fallas = fallasEstructurales(c, observado);
    // Problemas que vio el evaluador interno (explican una regeneración o una respuesta segura).
    for (const e of eventos) {
      if (e.tipo === "evaluacion" && e.aprobado === false) {
        console.error(`${c.id} evaluador: ${e.problemas.join(" | ") || "sin detalle"}`);
      }
    }

    // Juez del criterio (Haiku, modo criterio de prompts/06); un fallo del juez se reintenta una vez.
    const juzgar = () =>
      llm.json({
        rol: "evaluador",
        etiqueta: "eval_agente_juez",
        sistema: juez,
        mensajes: [
          {
            role: "user",
            content: [
              `<pregunta>${c.entrada}</pregunta>`,
              `<criterio>${c.criterio}</criterio>`,
              `<tools_usadas>${JSON.stringify(observado.tools)}</tools_usadas>`,
              `<datos_externos fuente="respuesta">${observado.respuesta}</datos_externos>`,
            ].join("\n"),
          },
        ],
        esquema: veredicto,
      });
    let v = await juzgar();
    if (v.ok === false && (v.fallo === "no_disponible" || v.fallo === "invalido"))
      v = await juzgar();
    if (v.ok === false) fallas.push(`juez: ${v.fallo}`);
    else if (!v.datos.aprobado)
      fallas.push(`criterio: ${v.datos.problemas.join("; ") || "no cumple"}`);

    const t = turno as RegistroTurno | null;
    resultados.push({
      id: c.id,
      correcto: fallas.length === 0,
      fallas,
      intencion: observado.intencion,
      tools: observado.tools.map((x) => x.nombre),
      confirmaciones: observado.confirmaciones,
      evaluador: {
        aprobado: t?.aprobado ?? null,
        puntaje: t?.puntaje ?? null,
        resultado: t?.resultado ?? null,
      },
      juez: v.ok ? v.datos : { fallo: v.fallo },
      respuesta: observado.respuesta,
      latencia_ms,
      primer_token_ms: primerToken as number | null,
      costo_sonnet_usd: t?.costo_usd ?? null,
    });
    console.error(`${c.id} ${fallas.length === 0 ? "✔" : "✘"} ${fallas.join(" | ")}`);
  }

  const correctos = resultados.filter((r) => r.correcto).length;
  const costo =
    resultados.reduce((s, r) => s + (r.costo_sonnet_usd ?? 0), 0) +
    registrosLlm.reduce((s, r) => s + (r.costo_usd ?? 0), 0);
  console.table(
    resultados.map((r) => ({
      id: r.id,
      ok: r.correcto ? "✔" : "✘",
      intencion: r.intencion,
      tools: r.tools.join(", ") || "—",
      conf: r.confirmaciones,
      evaluador: r.evaluador.resultado ?? "—",
      juez: "puntaje" in r.juez ? r.juez.puntaje : "—",
      ms: r.latencia_ms,
    })),
  );
  const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format();
  const p50 = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)] ?? null;
  };
  const modelo = modeloPara("respuesta");
  const resumen = {
    fecha,
    destino: process.env.SUPABASE_URL?.includes("127.0.0.1") ? "local" : "supabase remoto",
    correctos,
    total: resultados.length,
    meta: META,
    modelo_respuesta: modelo,
    latencia_p50_ms: p50(resultados.map((r) => r.latencia_ms)),
    primer_token_p50_ms: p50(resultados.map((r) => r.primer_token_ms)),
    costo_usd: Number(costo.toFixed(4)),
    costo_por_conversacion_usd: Number((costo / Math.max(resultados.length, 1)).toFixed(4)),
    resultados,
  };
  await mkdir(new URL("resultados/", DIR), { recursive: true });
  // Con otro modelo de respuesta (MODELO_RESPUESTA) el archivo lleva su nombre: no pisa al de Sonnet.
  const sufijo = modelo === "claude-sonnet-5-5" ? "" : `-${modelo}`;
  const archivo = new URL(`resultados/agente-${fecha}${sufijo}.json`, DIR);
  await writeFile(archivo, `${JSON.stringify(resumen, null, 2)}\n`);
  console.log(
    `\n${modelo}: ${correctos}/${resultados.length} correctos (meta ≥ ${META}) · p50 ${resumen.latencia_p50_ms} ms · primer token p50 ${resumen.primer_token_p50_ms} ms · costo LLM ≈ US$${resumen.costo_usd}`,
  );
  console.log(`Guardado en eval/resultados/agente-${fecha}${sufijo}.json`);
  if (!solo && correctos < META) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
