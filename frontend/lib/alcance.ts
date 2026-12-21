/**
 * Alcance de la app (CLAUDE.md regla 8). Las comunas y sus límites vienen de
 * comunas.generado.ts (`npm run comunas:generar -w backend`), igual que en el backend.
 */
import { COMUNAS, DATOS_COMUNAS, type Comuna } from "./comunas.generado";

export { COMUNAS, type Comuna };
export { comunaDe, dentroDelAlcance } from "./geo-alcance";

export const NOMBRE_COMUNA = Object.fromEntries(
  COMUNAS.map((c) => [c, DATOS_COMUNAS[c].nombre]),
) as Record<Comuna, string>;

/** Punto de partida cuando no hay GPS: un lugar conocido de cada comuna. */
export const CENTRO_COMUNA = Object.fromEntries(
  COMUNAS.map((c) => {
    const { lat, lng, nombre } = DATOS_COMUNAS[c].lugar;
    return [c, { lat, lng, lugar: nombre }];
  }),
) as Record<Comuna, { lat: number; lng: number; lugar: string }>;

/** Comunas en orden alfabético, para las listas que ve la persona. */
export const COMUNAS_POR_NOMBRE = [...COMUNAS].sort((a, b) =>
  NOMBRE_COMUNA[a].localeCompare(NOMBRE_COMUNA[b], "es"),
);

/** «Maipú · Metro Plaza de Maipú»: la comuna y el lugar desde el que se busca. */
export const etiquetaZona = (c: Comuna) => `${NOMBRE_COMUNA[c]} · ${CENTRO_COMUNA[c].lugar}`;

/** Cómo se nombra el alcance ante la persona (igual que en el backend). */
export const NOMBRE_ALCANCE = "las 28 comunas del Gran Santiago con Metro";
export const TEXTO_FUERA_DE_ALCANCE =
  "Por ahora cubrimos las 28 comunas del Gran Santiago con Metro, de Quilicura a Puente Alto y de Maipú a Las Condes.";

export const RADIOS = [300, 500, 1_000, 3_000] as const;
export type Radio = (typeof RADIOS)[number];
export const RADIO_INICIAL: Radio = 500;

/**
 * Privacidad (CLAUDE.md regla 6): la ubicación viaja en la URL de la consulta, y las URLs quedan
 * en los logs de Vercel. Se redondea a 3 decimales (~100 m) antes de salir del teléfono.
 */
export function redondear(n: number): number {
  return Math.round(n * 1_000) / 1_000;
}
