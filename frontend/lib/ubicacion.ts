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
