import { dentroDelAlcance } from "./alcance";

export type Ubicacion =
  | { ok: true; lat: number; lng: number }
  | { ok: false; motivo: "denegada" | "no_disponible" | "fuera_de_alcance" };

/** Pide la ubicación una vez. La exacta solo vive en memoria del teléfono. */
export function obtenerUbicacion(
  geo: Geolocation | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.geolocation,
  timeoutMs = 10_000,
): Promise<Ubicacion> {
  if (!geo) return Promise.resolve({ ok: false, motivo: "no_disponible" });
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      ({ coords }) =>
        resolve(
          dentroDelAlcance(coords.latitude, coords.longitude)
            ? { ok: true, lat: coords.latitude, lng: coords.longitude }
            : { ok: false, motivo: "fuera_de_alcance" },
        ),
      (err) => resolve({ ok: false, motivo: err.code === 1 ? "denegada" : "no_disponible" }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** Posición en vivo: la exacta, que nunca sale del teléfono (se redondea al enviarla). */
export type Posicion = { lat: number; lng: number; precision_m: number };
export type Seguir = (alCambiar: (p: Posicion) => void) => () => void;

/** Distancia mínima (m) que hay que moverse para volver a pedir datos al servidor. */
export const UMBRAL_NUEVA_BUSQUEDA_M = 200;

/**
 * Sigue la ubicación con alta precisión mientras se llame a la función que devuelve para
 * detenerla. Los errores intermitentes del GPS se ignoran: se conserva la última posición.
 */
export function seguirUbicacion(
  alCambiar: (p: Posicion) => void,
  geo: Geolocation | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.geolocation,
): () => void {
  if (!geo?.watchPosition) return () => undefined;
  const id = geo.watchPosition(
    ({ coords }) =>
      alCambiar({
        lat: coords.latitude,
        lng: coords.longitude,
        precision_m: Math.round(coords.accuracy),
      }),
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
  );
  return () => geo.clearWatch(id);
}
