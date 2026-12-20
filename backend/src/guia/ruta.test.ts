import { describe, expect, it } from "vitest";
import { crearApp } from "../crear-app.js";
import { ErrorBase } from "../datos/supabase.js";
import type { Lugar } from "../lugares/repositorio.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { DepsGuia } from "./ruta.js";

const COPEC: Lugar = {
  nombre: "Copec Providencia",
  tipo: "bencinera",
  comuna: "providencia",
  distancia_m: 320,
  lat: -33.42,
  lng: -70.61,
};
const PARQUE: Lugar = { ...COPEC, nombre: "Parque Balmaceda", tipo: "parque" };

function app(guia: Partial<DepsGuia> = {}) {
  const base = depsDePrueba().guia;
  return crearApp(depsDePrueba({ guia: { ...base, ...guia } }));
}

describe("GET /api/lugares", () => {
  it("busca por tipo con caché pública", async () => {
    const pedidos: unknown[] = [];
    const res = await app({
      lugares: async (c) => (pedidos.push(c), [PARQUE]),
    }).request("/api/lugares?tipo=parque&lat=-33.418&lng=-70.606&radio=1000");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("max-age=300");
    expect(await res.json()).toEqual({ lugares: [PARQUE], fuente: "openstreetmap" });
    expect(pedidos).toEqual([{ tipo: "parque", lat: -33.418, lng: -70.606, radio_m: 1000 }]);
  });

  it("acepta el tipo entretención", async () => {
    const pedidos: unknown[] = [];
    const res = await app({
      lugares: async (c) => (pedidos.push(c), []),
    }).request("/api/lugares?tipo=entretencion&lat=-33.418&lng=-70.606");
    expect(res.status).toBe(200);
    expect(pedidos).toEqual([expect.objectContaining({ tipo: "entretencion" })]);
  });

  it("rechaza tipo bencinera (tiene su propia ruta) y puntos fuera de las 4 comunas", async () => {
    const a = app();
    expect((await a.request("/api/lugares?tipo=bencinera&lat=-33.418&lng=-70.606")).status).toBe(
      400,
    );
    const fuera = await a.request("/api/lugares?tipo=parque&lat=-33.03&lng=-71.55");
    expect(fuera.status).toBe(400);
    expect(await fuera.json()).toMatchObject({ error: { codigo: "fuera_de_alcance" } });
  });

  it("si la base falla: 503 sin detalles internos", async () => {
    const res = await app({
      lugares: async () => {
        throw new ErrorBase("PGRST500", 500);
      },
    }).request("/api/lugares?tipo=parque&lat=-33.418&lng=-70.606");
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("PGRST500");
  });
});

describe("GET /api/bencineras", () => {
  it("lista por distancia, sin precios y con enlace a Bencina en Línea", async () => {
    const tipos: string[] = [];
    const res = await app({
      lugares: async (c) => (tipos.push(c.tipo), [COPEC]),
    }).request("/api/bencineras?lat=-33.418&lng=-70.606");
    expect(res.status).toBe(200);
    expect(tipos).toEqual(["bencinera"]);
    expect(await res.json()).toEqual({
      bencineras: [
        {
          nombre: "Copec Providencia",
          comuna: "providencia",
          distancia_m: 320,
          lat: -33.42,
          lng: -70.61,
        },
      ],
      precios: null,
      enlace_precios: "https://bencinaenlinea.cl",
      fuente: "openstreetmap",
    });
  });

  it("no ordena por precio: no hay precios", async () => {
    const res = await app().request("/api/bencineras?lat=-33.418&lng=-70.606&orden=precio");
    expect(res.status).toBe(400);
  });
});

describe("GET /api/trafico", () => {
  it("devuelve el tiempo sin tráfico con coordenadas redondeadas y enlace a Waze", async () => {
    const pedidos: unknown[] = [];
    const res = await app({
      ruta: async (o, d) => (
        pedidos.push([o, d]),
        { duracion_min: 12, distancia_km: 4.1, fuente: "osrm" }
      ),
    }).request("/api/trafico?origen=-33.45678,-70.65432&destino=-33.41812,-70.60634");
    expect(res.status).toBe(200);
    const cuerpo = await res.json();
    expect(cuerpo).toMatchObject({
      duracion_min: null,
      duracion_sin_trafico_min: 12,
      fuente: "osrm",
      enlace_waze: "https://waze.com/ul?ll=-33.418,-70.606&navigate=yes",
    });
    expect(pedidos).toEqual([
      [
        { lat: -33.457, lng: -70.654 },
        { lat: -33.418, lng: -70.606 },
      ],
    ]);
  });

  it("rechaza nombres de lugar y destinos fuera de alcance", async () => {
    const a = app();
    expect(
      (await a.request("/api/trafico?origen=Plaza%20de%20Armas&destino=-33.418,-70.606")).status,
    ).toBe(400);
    const fuera = await a.request("/api/trafico?origen=-33.45,-70.65&destino=-33.03,-71.55");
    expect(await fuera.json()).toMatchObject({ error: { codigo: "fuera_de_alcance" } });
  });
});
