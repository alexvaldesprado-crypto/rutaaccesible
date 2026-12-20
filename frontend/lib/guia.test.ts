import { describe, expect, it, vi } from "vitest";
import { AVISOS, pedirBencineras, pedirLugares, pedirTrafico } from "./guia";

const respuesta = (cuerpo: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(cuerpo), { status })) as unknown as typeof fetch;

describe("guía local", () => {
  it("pide lugares con coordenadas redondeadas a 3 decimales", async () => {
    const f = respuesta({ lugares: [] });
    await pedirLugares("parque", { lat: -33.418123, lng: -70.606789 }, f);
    expect(vi.mocked(f).mock.calls[0]?.[0]).toBe(
      "/api/lugares?tipo=parque&lat=-33.418&lng=-70.607&radio=1500",
    );
  });

  it("tráfico: origen y destino como texto redondeado", async () => {
    const f = respuesta({
      duracion_sin_trafico_min: 9,
      distancia_km: 3,
      fuente: "osrm",
      resumen: "Unos 9 min",
      enlace_waze: "https://waze.com/ul?ll=-33.418,-70.606&navigate=yes",
    });
    const r = await pedirTrafico(
      { lat: -33.45678, lng: -70.65432 },
      { lat: -33.4181, lng: -70.6063 },
      f,
    );
    expect(r.ok).toBe(true);
    expect(vi.mocked(f).mock.calls[0]?.[0]).toBe(
      "/api/trafico?origen=-33.457%2C-70.654&destino=-33.418%2C-70.606",
    );
  });

  it("distingue error del servidor y falta de red", async () => {
    expect(await pedirBencineras({ lat: -33.4, lng: -70.6 }, respuesta({}, 503))).toEqual({
      ok: false,
      fallo: "servidor",
    });
    const sinRed = vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await pedirBencineras({ lat: -33.4, lng: -70.6 }, sinRed)).toEqual({
      ok: false,
      fallo: "sin_red",
    });
  });

  it("los avisos son solo enlaces https a fuentes oficiales", () => {
    expect(AVISOS.length).toBeGreaterThanOrEqual(5);
    for (const a of AVISOS) expect(a.url).toMatch(/^https:\/\//);
  });
});
