import { describe, expect, it, vi } from "vitest";
import { buscarPlazas, urlBusqueda } from "./plazas";

const PLAZA = {
  id: "11111111-0000-0000-0000-000000000001",
  comuna: "providencia",
  direccion: "Av. Andrés Bello 2425",
  capacidad: 2,
  fuente: "propio",
  verificado: true,
  lat: -33.4176,
  lng: -70.6062,
  distancia_m: 120,
  estado_estimado: "libre",
  ultimo_reporte: null,
};
const json = (status: number, cuerpo: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(cuerpo), { status }));

describe("urlBusqueda", () => {
  it("redondea la ubicación a 3 decimales antes de ponerla en la URL", () => {
    const url = urlBusqueda({ lat: -33.417512345, lng: -70.606598765, radio: 500 });
    expect(url).toBe("/api/estacionamientos?lat=-33.418&lng=-70.607&radio=500");
  });

  it("agrega la comuna solo si se filtra", () => {
    expect(urlBusqueda({ lat: -33.45, lng: -70.6, radio: 1_000, comuna: "nunoa" })).toContain(
      "comuna=nunoa",
    );
  });
});

describe("buscarPlazas", () => {
  const c = { lat: -33.4175, lng: -70.6065, radio: 500 as const };

  it("devuelve los datos validados", async () => {
    const r = await buscarPlazas(
      c,
      json(200, { estacionamientos: [PLAZA], total: 1, radio_m: 500 }),
    );
    expect(r).toEqual({ ok: true, datos: { estacionamientos: [PLAZA], total: 1, radio_m: 500 } });
  });

  it.each([
    ["sin_red", vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("Failed to fetch")))],
    ["fuera_de_alcance", json(400, { ok: false, error: { codigo: "fuera_de_alcance" } })],
    [
      "demasiadas_solicitudes",
      json(429, { ok: false, error: { codigo: "demasiadas_solicitudes" } }),
    ],
    ["servidor", json(503, { ok: false })],
    ["servidor", json(200, { inesperado: true })],
  ])("clasifica el fallo %s", async (fallo, fetcher) => {
    expect(await buscarPlazas(c, fetcher)).toEqual({ ok: false, fallo });
  });
});
