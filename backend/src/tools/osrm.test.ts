import { afterEach, describe, expect, it, vi } from "vitest";
import { sinCacheJson } from "../lib/cache-json.js";
import { estimarRuta, rutaOsrm } from "./osrm.js";

afterEach(() => vi.unstubAllGlobals());

const origen = { lat: -33.4255, lng: -70.6145 };

describe("OSRM (consultar_trafico)", () => {
  const destino = { lat: -33.4036, lng: -70.5737 };

  it("usa la duración de OSRM con coordenadas redondeadas", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ code: "Ok", routes: [{ duration: 750, distance: 5_430 }] }),
    );
    vi.stubGlobal("fetch", fetch);
    const r = await rutaOsrm(sinCacheJson, () => undefined)(
      { lat: -33.425512, lng: -70.614567 },
      destino,
    );
    expect(r).toEqual({ duracion_min: 13, distancia_km: 5.4, fuente: "osrm" });
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toContain(
      "/-70.615,-33.426;-70.574,-33.404?",
    );
  });

  it("si OSRM no responde, usa la estimación local", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("red");
      }),
    );
    const registrar = vi.fn();
    const r = await rutaOsrm(sinCacheJson, registrar)(origen, destino);
    expect(r.fuente).toBe("estimacion");
    expect(registrar).toHaveBeenCalledWith({ evento: "osrm_respaldo" });
  });

  it("la estimación aplica 1,4 × línea recta a 22 km/h", () => {
    const r = estimarRuta(origen, destino);
    // ~4,6 km en línea recta → ~6,4 km → ~18 min
    expect(r.distancia_km).toBeGreaterThan(6);
    expect(r.distancia_km).toBeLessThan(7);
    expect(r.duracion_min).toBeGreaterThanOrEqual(16);
    expect(r.duracion_min).toBeLessThanOrEqual(19);
  });
});
