import type { LlamarRpc } from "../datos/supabase.js";
import type { Llm } from "../llm/llm.js";
import { cargarPrompt } from "../prompts/cargar.js";
import { buscarFragmentos } from "./buscar.js";
import type { CacheEmbeddings } from "./cache.js";
import { responderConGuia, type ResultadoRag } from "./responder.js";
import type { Embeber } from "./voyage.js";

export type PreguntarGuia = (pregunta: string) => Promise<ResultadoRag>;

/** Sistema del RAG: identidad y reglas comunes (01) + tarea con citas (03), desde prompts/. */
export async function sistemaRag(): Promise<string> {
  const [sistema, contenido] = await Promise.all([
    cargarPrompt("01_system"),
    cargarPrompt("03_contenido"),
  ]);
  return `${sistema.cuerpo}\n\n${contenido.cuerpo}`;
}

export function crearServicioRag(deps: {
  embeber: Embeber;
  rpc: LlamarRpc;
  cache: CacheEmbeddings;
  llm: Llm;
  cargarSistema?: () => Promise<string>;
}): PreguntarGuia {
  // Los prompts se leen una vez por instancia; si falla la lectura se reintenta en la siguiente.
  let sistema: Promise<string> | null = null;
  const obtenerSistema = () => {
    sistema ??= (deps.cargarSistema ?? sistemaRag)().catch((err: unknown) => {
      sistema = null;
      throw err;
    });
    return sistema;
  };
  return async (pregunta) => {
    const [busqueda, texto] = await Promise.all([
      buscarFragmentos(pregunta, deps),
      obtenerSistema(),
    ]);
    return responderConGuia(pregunta, busqueda, { llm: deps.llm, sistema: texto });
  };
}
