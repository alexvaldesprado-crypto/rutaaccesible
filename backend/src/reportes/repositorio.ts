import { z } from "zod";
import { codigoPostgrest, ErrorBase, type LlamarRest } from "../datos/supabase.js";
import { filaReporte, type NuevoReporte, type ReportePublico } from "./esquemas.js";

export type ResultadoReporte =
  | { tipo: "creado"; reporte: ReportePublico }
  | { tipo: "repetido"; reporte: ReportePublico }
  | { tipo: "conflicto" }
  | { tipo: "plaza_inexistente" };

export interface RepositorioReportes {
  crear(usuarioId: string, datos: NuevoReporte): Promise<ResultadoReporte>;
}

const COLUMNAS = "id,estacionamiento_id,estado,creado_en,expira_en,usuario_id,idempotency_key";

function publico(f: z.infer<typeof filaReporte>): ReportePublico {
  return {
    id: f.id,
    estacionamiento_id: f.estacionamiento_id,
    estado: f.estado,
    creado_en: f.creado_en,
    expira_en: f.expira_en,
  };
}

/**
 * Inserta con la service_role: la autorización vive aquí (usuario_id sale del JWT verificado,
 * nunca del cuerpo). La idempotencia la garantiza el unique de idempotency_key.
 */
export function repositorioReportesSupabase(rest: LlamarRest): RepositorioReportes {
  return {
    async crear(usuarioId, datos) {
      const fila = { ...datos, usuario_id: usuarioId };
      const res = await rest("POST", `reportes?select=${COLUMNAS}`, {
        cuerpo: fila,
        prefer: "return=representation",
      });
      if (res.status === 201) {
        const [creada] = z.array(filaReporte).parse(res.cuerpo);
        if (!creada) throw new ErrorBase("sin_fila", 500);
        return { tipo: "creado", reporte: publico(creada) };
      }
      const codigo = codigoPostgrest(res.cuerpo);
      if (codigo === "23503") return { tipo: "plaza_inexistente" };
      if (codigo === "23505") {
        // Misma idempotency_key: si es el mismo usuario y el mismo contenido, es un reintento.
        const previa = await rest(
          "GET",
          `reportes?select=${COLUMNAS}&idempotency_key=eq.${encodeURIComponent(datos.idempotency_key)}`,
        );
        const [f] = z.array(filaReporte).parse(previa.cuerpo);
        const mismo =
          f &&
          f.usuario_id === usuarioId &&
          f.estacionamiento_id === datos.estacionamiento_id &&
          f.estado === datos.estado;
        return mismo ? { tipo: "repetido", reporte: publico(f) } : { tipo: "conflicto" };
      }
      throw new ErrorBase(codigo ?? "desconocido", res.status);
    },
  };
}
