// Copia idéntica de backend/src/dominio/geo-alcance.ts, salvo la extensión del import (un test lo comprueba): el backend y el frontend
// deciden igual si un punto está dentro del alcance.
import { COMUNAS, DATOS_COMUNAS, type Comuna } from "./comunas.generado";

/**
 * Margen fuera del límite que todavía cuenta como dentro: absorbe la simplificación del límite
 * (~50 m), el error del GPS y las calles que son frontera entre dos comunas.
 */
export const MARGEN_BORDE_M = 300;

const M_POR_GRADO_LAT = 110_540;

type Anillo = [number, number][];
interface Caja {
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
}

const margenLat = MARGEN_BORDE_M / M_POR_GRADO_LAT;
const margenLng = MARGEN_BORDE_M / (M_POR_GRADO_LAT * Math.cos((33.45 * Math.PI) / 180));

/** Caja de cada comuna, ampliada por el margen, para descartar rápido. */
const CAJAS = Object.fromEntries(
  COMUNAS.map((c) => {
    const pts = DATOS_COMUNAS[c].limites.flat();
    const lats = pts.map((p) => p[1]);
    const lngs = pts.map((p) => p[0]);
    return [
      c,
      {
        latMin: Math.min(...lats) - margenLat,
        latMax: Math.max(...lats) + margenLat,
        lngMin: Math.min(...lngs) - margenLng,
        lngMax: Math.max(...lngs) + margenLng,
      },
    ];
  }),
) as Record<Comuna, Caja>;

function dentroDelAnillo(lat: number, lng: number, anillo: Anillo): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const p = anillo[i];
    const q = anillo[j];
    if (!p || !q) continue;
    const [x1, y1] = p;
    const [x2, y2] = q;
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
      dentro = !dentro;
    }
  }
  return dentro;
}

/** Distancia en metros del punto al borde del anillo (aproximación plana, válida a esta escala). */
function metrosAlBorde(lat: number, lng: number, anillo: Anillo): number {
  const kx = M_POR_GRADO_LAT * Math.cos((lat * Math.PI) / 180);
  let minimo = Infinity;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const p = anillo[j];
    const q = anillo[i];
    if (!p || !q) continue;
    const ax = (p[0] - lng) * kx;
    const ay = (p[1] - lat) * M_POR_GRADO_LAT;
    const bx = (q[0] - lng) * kx;
    const by = (q[1] - lat) * M_POR_GRADO_LAT;
    const dx = bx - ax;
    const dy = by - ay;
    const largo2 = dx * dx + dy * dy;
    const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo2));
    minimo = Math.min(minimo, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return minimo;
}

function enCaja(lat: number, lng: number, c: Caja): boolean {
  return lat >= c.latMin && lat <= c.latMax && lng >= c.lngMin && lng <= c.lngMax;
}

/**
 * Comuna del alcance que contiene el punto; si no cae dentro de ninguna, la más cercana a menos
 * de MARGEN_BORDE_M. `null` si está fuera del alcance.
 */
export function comunaDe(lat: number, lng: number): Comuna | null {
  const candidatas = COMUNAS.filter((c) => enCaja(lat, lng, CAJAS[c]));
  for (const c of candidatas) {
    if (DATOS_COMUNAS[c].limites.some((a) => dentroDelAnillo(lat, lng, a))) return c;
  }
  let mejor: Comuna | null = null;
  let distancia = MARGEN_BORDE_M;
  for (const c of candidatas) {
    for (const a of DATOS_COMUNAS[c].limites) {
      const d = metrosAlBorde(lat, lng, a);
      if (d <= distancia) {
        distancia = d;
        mejor = c;
      }
    }
  }
  return mejor;
}

export function dentroDelAlcance(lat: number, lng: number): boolean {
  return comunaDe(lat, lng) !== null;
}
