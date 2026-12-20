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
