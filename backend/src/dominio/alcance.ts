/** Alcance geográfico de la app (CLAUDE.md regla 8): solo las 4 comunas y radio ≤ 3.000 m. */
export const COMUNAS = ["santiago", "providencia", "las_condes", "nunoa"] as const;
export type Comuna = (typeof COMUNAS)[number];

/** Caja que contiene las 4 comunas: fuera de ella la búsqueda está fuera de alcance. */
export const CAJA_ALCANCE = { latMin: -33.53, latMax: -33.36, lngMin: -70.72, lngMax: -70.47 };

export const RADIO_MAX_M = 3_000;
export const RADIO_POR_DEFECTO_M = 500;

export function dentroDelAlcance(lat: number, lng: number): boolean {
  const c = CAJA_ALCANCE;
  return lat >= c.latMin && lat <= c.latMax && lng >= c.lngMin && lng <= c.lngMax;
}
