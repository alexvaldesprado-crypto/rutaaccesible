/** Distancia en metros entre dos puntos (fórmula del haversine; error < 0,5 % a escala urbana). */
export function distanciaM(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Región Metropolitana aproximada: desde aquí se puede partir hacia las comunas del alcance. */
export const CAJA_ORIGEN = { latMin: -33.8, latMax: -33.2, lngMin: -71.0, lngMax: -70.4 };

export function dentroDeOrigen(lat: number, lng: number): boolean {
  const c = CAJA_ORIGEN;
  return lat >= c.latMin && lat <= c.latMax && lng >= c.lngMin && lng <= c.lngMax;
}
