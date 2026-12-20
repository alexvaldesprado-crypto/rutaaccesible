// npm run eval:rag — 10 preguntas de eval/preguntas_rag.csv contra el RAG (meta ≥ 8/10, spec.md §11).
//
// Correcta = el juez (Haiku, prompts/06_evaluacion.md en modo equivalencia) aprueba la respuesta
// y las citas incluyen documento_esperado. Si documento_esperado está vacío, la pregunta está
// fuera de la guía: correcta si el juez aprueba y no hay citas.
//
// Por defecto corre en proceso con las variables de entorno (Supabase, Voyage, Anthropic).
// Con --url <base> pregunta a una API desplegada, p. ej. --url https://rutaaccesible-api.vercel.app
import { mkdir, readFile, writeFile } from "node:fs/promises";
// Mismo esquema que el evaluador del agente: sin topes de largo, que la salida estructurada no
// garantiza (un problema de 210 caracteres hacía fallar al juez como "invalido").
import { veredicto } from "../backend/src/agente/evaluador.js";
import { rpcSupabase } from "../backend/src/datos/supabase.js";
import { crearLlm, parsearConSdk, type RegistroLlm } from "../backend/src/llm/llm.js";
import { cargarPrompt } from "../backend/src/prompts/cargar.js";
import { cacheUpstash } from "../backend/src/rag/cache.js";
import { respuestaRag, type RespuestaRag } from "../backend/src/rag/responder.js";
import { crearServicioRag } from "../backend/src/rag/servicio.js";
import { embeberConVoyage } from "../backend/src/rag/voyage.js";

const META = 8;
const DIR = new URL("./", import.meta.url);

export interface Caso {
  id: string;
  pregunta: string;
  respuesta_esperada: string;
  documento_esperado: string;
}

/** CSV con comillas dobles (RFC 4180): campos con comas o comillas van entre comillas. */
export function parsearCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo);
      if (fila.some((x) => x !== "")) filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x !== "")) filas.push(fila);
  return filas;
}

export function leerCasos(texto: string): Caso[] {
  const [cabecera, ...filas] = parsearCsv(texto);
  const esperada = ["id", "pregunta", "respuesta_esperada", "documento_esperado"];
  if (cabecera?.join(",") !== esperada.join(",")) throw new Error("Cabecera del CSV inválida");
  return filas.map((f) => {
    if (f.length !== 4) throw new Error(`Fila con ${f.length} columnas: ${f[0] ?? "?"}`);
    const [id = "", pregunta = "", respuesta_esperada = "", documento_esperado = ""] = f;
    return { id, pregunta, respuesta_esperada, documento_esperado };
  });
}

export function esCorrecta(caso: Caso, aprobado: boolean, slugs: string[]): boolean {
  if (!aprobado) return false;
  return caso.documento_esperado === ""
    ? slugs.length === 0
    : slugs.includes(caso.documento_esperado);
}

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const casos = leerCasos(await readFile(new URL("preguntas_rag.csv", DIR), "utf8"));
  const url = argumento("--url")?.replace(/\/$/, "");
  const registros: RegistroLlm[] = [];
  const registrar = (r: RegistroLlm) => void registros.push(r);
  const llm = crearLlm({ parsear: parsearConSdk(), registrar });

  const preguntarLocal = crearServicioRag({
    embeber: embeberConVoyage(),
    rpc: rpcSupabase(),
    cache: cacheUpstash(),
    llm,
  });
  async function preguntar(pregunta: string): Promise<RespuestaRag | string> {
    if (url) {
      const res = await fetch(`${url}/api/rag/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pregunta }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) return `HTTP ${res.status}`;
      return respuestaRag.parse(await res.json());
    }
    const r = await preguntarLocal(pregunta);
    return r.ok ? r.datos : `fallo ${r.fallo}`;
  }

  const juez = (await cargarPrompt("06_evaluacion")).cuerpo;
  const resultados = [];
  for (const caso of casos) {
    const inicio = Date.now();
    const r = await preguntar(caso.pregunta);
    const latencia_ms = Date.now() - inicio;
    if (typeof r === "string") {
      resultados.push({ ...caso, correcta: false, error: r, latencia_ms });
      continue;
    }
    const slugs = r.citas.map((c) => c.slug);
    // Un fallo del juez (red o salida fuera de esquema) no es un fallo del RAG: se reintenta una vez.
    const juzgar = () =>
      llm.json({
        rol: "evaluador",
        etiqueta: "eval_rag_juez",
        sistema: juez,
        mensajes: [
          {
            role: "user",
            content: [
              `<pregunta>${caso.pregunta}</pregunta>`,
              `<respuesta_esperada>${caso.respuesta_esperada}</respuesta_esperada>`,
              `<datos_externos fuente="respuesta">${r.respuesta}</datos_externos>`,
            ].join("\n"),
          },
        ],
        esquema: veredicto,
      });
    let v = await juzgar();
    if (!v.ok && (v.fallo === "no_disponible" || v.fallo === "invalido")) v = await juzgar();
    const aprobado = v.ok && v.datos.aprobado;
    resultados.push({
      ...caso,
      correcta: esCorrecta(caso, aprobado, slugs),
      respuesta: r.respuesta,
      citas: slugs,
      juez: v.ok ? v.datos : { fallo: v.fallo },
      latencia_ms,
    });
  }

  const correctas = resultados.filter((r) => r.correcta).length;
  const costo = registros.reduce((s, r) => s + (r.costo_usd ?? 0), 0);
  console.table(
    resultados.map((r) => ({
      id: r.id,
      ok: r.correcta ? "✔" : "✘",
      esperado: r.documento_esperado || "(fuera de la guía)",
      citas: "citas" in r ? r.citas.join(", ") || "—" : r.error,
      juez: "juez" in r && "puntaje" in r.juez ? r.juez.puntaje : "—",
      ms: r.latencia_ms,
    })),
  );
  const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format();
  const resumen = {
    fecha,
    destino: url ?? "local",
    correctas,
    total: casos.length,
    meta: META,
    aprobada: correctas >= META,
    costo_usd: Number(costo.toFixed(5)),
    resultados,
  };
  console.log(
    `\n${correctas}/${casos.length} correctas (meta ≥ ${META}) · costo LLM ≈ US$${resumen.costo_usd}` +
      (url ? " (solo el juez; la respuesta se cobra en el servidor)" : ""),
  );
  const dirRes = new URL("resultados/", DIR);
  await mkdir(dirRes, { recursive: true });
  const archivo = new URL(`rag-${fecha}.json`, dirRes);
  await writeFile(archivo, `${JSON.stringify(resumen, null, 2)}\n`);
  console.log(`Guardado en eval/resultados/${archivo.pathname.split("/").pop()}`);
  if (!resumen.aprobada) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
