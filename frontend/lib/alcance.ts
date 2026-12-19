/** Alcance de la app (CLAUDE.md regla 8), espejo de backend/src/dominio/alcance.ts. */
export const COMUNAS = ["santiago", "providencia", "las_condes", "nunoa"] as const;
export type Comuna = (typeof COMUNAS)[number];

export const NOMBRE_COMUNA: Record<Comuna, string> = {
  santiago: "Santiago Centro",
  providencia: "Providencia",
  las_condes: "Las Condes",
  nunoa: "Ñuñoa",
};

/** Punto de partida cuando no hay GPS: un lugar conocido de cada comuna. */
export const CENTRO_COMUNA: Record<Comuna, { lat: number; lng: number; lugar: string }> = {
  santiago: { lat: -33.4378, lng: -70.6505, lugar: "Plaza de Armas" },
  providencia: { lat: -33.4175, lng: -70.6065, lugar: "Costanera Center" },
  las_condes: { lat: -33.4146, lng: -70.5838, lugar: "Escuela Militar" },
  nunoa: { lat: -33.4545, lng: -70.5975, lugar: "Plaza Ñuñoa" },
};

export const RADIOS = [300, 500, 1_000, 3_000] as const;
export type Radio = (typeof RADIOS)[number];
export const RADIO_INICIAL: Radio = 500;

const CAJA = { latMin: -33.53, latMax: -33.36, lngMin: -70.72, lngMax: -70.47 };

export function dentroDelAlcance(lat: number, lng: number): boolean {
  return lat >= CAJA.latMin && lat <= CAJA.latMax && lng >= CAJA.lngMin && lng <= CAJA.lngMax;
}

/**
 * Privacidad (CLAUDE.md regla 6): la ubicación viaja en la URL de la consulta, y las URLs quedan
 * en los logs de Vercel. Se redondea a 3 decimales (~100 m) antes de salir del teléfono.
 */
export function redondear(n: number): number {
  return Math.round(n * 1_000) / 1_000;
}
