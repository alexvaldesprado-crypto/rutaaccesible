import { z } from "zod";

export const ESTADOS_REPORTE = ["libre", "ocupado", "mal_uso", "inexistente"] as const;

/** Cuerpo de POST /api/reportes (spec.md §6). */
export const nuevoReporte = z.object({
  estacionamiento_id: z.guid(),
  estado: z.enum(ESTADOS_REPORTE),
  idempotency_key: z.string().trim().min(8).max(100),
});
export type NuevoReporte = z.infer<typeof nuevoReporte>;

/** Lo que se devuelve al cliente: nunca usuario_id ni idempotency_key. */
export const reportePublico = z.object({
  id: z.guid(),
  estacionamiento_id: z.guid(),
  estado: z.enum(ESTADOS_REPORTE),
  creado_en: z.string(),
  expira_en: z.string(),
});
export type ReportePublico = z.infer<typeof reportePublico>;

export const filaReporte = reportePublico.extend({
  usuario_id: z.guid(),
  idempotency_key: z.string(),
});
