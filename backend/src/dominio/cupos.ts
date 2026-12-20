/**
 * Cupos reservados para personas con discapacidad que exige la norma según el total de
 * estacionamientos del recinto (Ley 20.422 y OGUC art. 2.4.2):
 * 1–20 → 1 · 21–50 → 2 · 51–200 → 3 · 201–400 → 4 · 401–500 → 5 · más de 500 → 1 % (hacia arriba).
 * Es lo que la ley exige, no lo que hay: la app lo muestra como "estimado por norma".
 */
export function cuposReservadosExigidos(total: number | null | undefined): number | null {
  if (total === null || total === undefined || !Number.isFinite(total) || total < 1) return null;
  if (total <= 20) return 1;
  if (total <= 50) return 2;
  if (total <= 200) return 3;
  if (total <= 400) return 4;
  if (total <= 500) return 5;
  return Math.ceil(total / 100);
}
