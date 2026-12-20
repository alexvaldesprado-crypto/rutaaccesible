/**
 * Alcance geográfico de la app (CLAUDE.md regla 8): las comunas de comunas-fuente.ts (límites
 * reales de OSM, con un margen en los bordes) y radio ≤ 3.000 m.
 */
export { COMUNAS, DATOS_COMUNAS, type Comuna } from "./comunas.generado.js";
export { comunaDe, dentroDelAlcance, MARGEN_BORDE_M } from "./geo-alcance.js";

/** Cómo se nombra el alcance ante la persona. */
export const NOMBRE_ALCANCE = "las 28 comunas del Gran Santiago con Metro";
export const TEXTO_FUERA_DE_ALCANCE =
  "Por ahora cubrimos las 28 comunas del Gran Santiago con Metro, de Quilicura a Puente Alto y de Maipú a Las Condes.";

export const RADIO_MAX_M = 3_000;
export const RADIO_POR_DEFECTO_M = 500;
