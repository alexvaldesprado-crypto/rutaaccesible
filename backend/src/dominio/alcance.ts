/**
 * Alcance geográfico de la app (CLAUDE.md regla 8): las comunas de comunas-fuente.ts (límites
 * reales de OSM, con un margen en los bordes) y radio ≤ 3.000 m.
 */
export { COMUNAS, DATOS_COMUNAS, type Comuna } from "./comunas.generado.js";
export { comunaDe, dentroDelAlcance, MARGEN_BORDE_M } from "./geo-alcance.js";

export const RADIO_MAX_M = 3_000;
export const RADIO_POR_DEFECTO_M = 500;
