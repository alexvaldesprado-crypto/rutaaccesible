import type { z } from "zod";
import type { Resultado } from "../lib/resultado.js";
import type { RepositorioEstacionamientos } from "../estacionamientos/repositorio.js";
import type { AlmacenPropuestas } from "../agente/propuestas.js";
import type { ResultadoBusqueda } from "../rag/buscar.js";
import type { BuscarLugares } from "../lugares/repositorio.js";
import type { RepositorioMetro } from "../metro/repositorio.js";
import type { CalcularRuta } from "./osrm.js";

/** Servicios que usan las tools; los tests inyectan dobles sin red. */
export interface DepsTools {
  estacionamientos: RepositorioEstacionamientos;
  lugares: BuscarLugares;
  metro: Pick<RepositorioMetro, "cercanas">;
  ruta: CalcularRuta;
  guia: (pregunta: string) => Promise<ResultadoBusqueda>;
  propuestas: AlmacenPropuestas;
}

/**
 * Quién pide la tool. Lo arma el backend con la sesión y el JWT verificado, nunca el LLM:
 * la autorización vive en el código (regla 7).
 */
export interface ContextoTool {
  sesionId: string;
  /** null si la persona no inició sesión (usuario anónimo de Supabase incluido = con sesión). */
  usuarioId: string | null;
  deps: DepsTools;
}

/** Contrato de cada tool (CLAUDE.md, convenciones): un archivo por tool en src/tools/. */
export interface Tool<E extends z.ZodType, S extends z.ZodType> {
  nombre: string;
  descripcion: string;
  inputSchema: E;
  outputSchema: S;
  ejecutar(entrada: z.infer<E>, ctx: ContextoTool): Promise<Resultado<z.infer<S>>>;
}
