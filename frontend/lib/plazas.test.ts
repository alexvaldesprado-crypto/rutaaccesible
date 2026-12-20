import { describe, expect, it, vi } from "vitest";
import { buscarPlazas, textoNorma, urlBusqueda } from "./plazas";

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
    expect(r).toEqual({
      ok: true,
      datos: {
        // Respuestas sin categoría (API anterior) se leen como reservados.
        estacionamientos: [{ ...PLAZA, categoria: "reservado", cupos_totales: null }],
        total: 1,
        radio_m: 500,
      },
    });
  });

  it("publicos=no solo si se piden únicamente los reservados", () => {
    expect(urlBusqueda({ ...c, publicos: false })).toContain("publicos=no");
    expect(urlBusqueda(c)).not.toContain("publicos");
  });

  it("el texto de la norma nunca lo presenta como verificado", () => {
    expect(textoNorma({ capacidad: 5, cupos_totales: 450 })).toBe(
      "Uso público: por norma debería tener al menos 5 cupos reservados (de 450 en total); no verificado",
    );
    expect(textoNorma({ capacidad: 1, cupos_totales: null })).toContain(
      "al menos 1 cupo reservado;",
    );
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
