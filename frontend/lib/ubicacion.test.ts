import { describe, expect, it, vi } from "vitest";
import { obtenerUbicacion, seguirUbicacion, type Posicion } from "./ubicacion";

function geo(r: { lat: number; lng: number } | { code: number }): Geolocation {
  return {
    getCurrentPosition: (ok, err) =>
      "code" in r
        ? err?.({ code: r.code } as GeolocationPositionError)
        : ok({ coords: { latitude: r.lat, longitude: r.lng } } as GeolocationPosition),
  } as Geolocation;
}

describe("obtenerUbicacion", () => {
  it("devuelve la ubicación si está dentro del alcance", async () => {
    expect(await obtenerUbicacion(geo({ lat: -33.4175, lng: -70.6065 }))).toEqual({
      ok: true,
      lat: -33.4175,
      lng: -70.6065,
    });
  });

  it.each([
    ["fuera_de_alcance", geo({ lat: -33.0472, lng: -71.6127 })],
    ["denegada", geo({ code: 1 })],
    ["no_disponible", geo({ code: 3 })],
    ["no_disponible", undefined],
  ])("%s", async (motivo, g) => {
    expect(await obtenerUbicacion(g)).toEqual({ ok: false, motivo });
  });
});

describe("seguirUbicacion", () => {
  it("sigue con alta precisión, entrega la posición exacta y se detiene", () => {
    let alCambiar: PositionCallback = () => undefined;
    const g = {
      watchPosition: vi.fn((ok: PositionCallback, _e: unknown, o: PositionOptions) => {
        alCambiar = ok;
        expect(o.enableHighAccuracy).toBe(true);
        return 7;
      }),
      clearWatch: vi.fn(),
    } as unknown as Geolocation;
    const vistas: Posicion[] = [];
    const parar = seguirUbicacion((p) => vistas.push(p), g);
    alCambiar({
      coords: { latitude: -33.41751, longitude: -70.60652, accuracy: 12.4 },
    } as GeolocationPosition);
    expect(vistas).toEqual([{ lat: -33.41751, lng: -70.60652, precision_m: 12 }]);
    parar();
    expect(g.clearWatch).toHaveBeenCalledWith(7);
  });

  it("sin geolocalización no hace nada", () => {
    expect(() => seguirUbicacion(() => undefined, undefined)()).not.toThrow();
  });
});
