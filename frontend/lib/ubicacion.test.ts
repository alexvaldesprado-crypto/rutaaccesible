import { describe, expect, it } from "vitest";
import { obtenerUbicacion } from "./ubicacion";

function geo(r: { lat: number; lng: number } | { code: number }): Geolocation {
  return {
    getCurrentPosition: (ok, err) =>
      "code" in r
        ? err?.({ code: r.code } as GeolocationPositionError)
        : ok({ coords: { latitude: r.lat, longitude: r.lng } } as GeolocationPosition),
  } as Geolocation;
}

describe("obtenerUbicacion", () => {
  it("devuelve la ubicación si está en las 4 comunas", async () => {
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
