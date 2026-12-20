import { describe, expect, it } from "vitest";
import { aFilasEstacion, consultaMetro } from "./osm.js";

const estacion = (id: number, nombre: string, lat: number, lon: number) => ({
  type: "node",
  id,
  lat,
  lon,
  tags: { railway: "station", station: "subway", name: nombre, network: "Metro de Santiago" },
});
const parada = (id: number, lat: number, lon: number) => ({
  type: "node",
  id,
  lat,
  lon,
  tags: { public_transport: "stop_position" },
});
const linea = (id: number, ref: string, paradas: number[], extra: Record<string, string> = {}) => ({
  type: "relation",
  id,
  members: paradas.map((p) => ({ type: "node", ref: p, role: "stop" })),
  tags: { route: "subway", network: "Metro de Santiago", ref, ...extra },
});

describe("metro desde OSM", () => {
  it("la consulta pide líneas, paradas y estaciones de la red completa", () => {
    const q = consultaMetro();
    expect(q).toContain('rel["route"="subway"]["network"="Metro de Santiago"]');
    expect(q).toContain('node["railway"="station"]["station"="subway"]');
  });

  it("asigna a cada estación las líneas cuyas paradas están cerca, con combinaciones", () => {
    const filas = aFilasEstacion(
      [
        estacion(1, "Baquedano", -33.4372, -70.6345),
        estacion(2, "Salvador", -33.4334, -70.6276),
        parada(10, -33.4373, -70.6346), // L1 en Baquedano
        parada(11, -33.4371, -70.6344), // L5 en Baquedano
        parada(12, -33.4335, -70.6277), // L1 en Salvador
        linea(100, "L1", [10, 12]),
        linea(101, "L5", [11]),
      ],
      new Date("2026-12-20T00:00:00Z"),
    );
    expect(filas).toEqual([
      {
        osm_id: "node/1",
        nombre: "Baquedano",
        lineas: ["L1", "L5"],
        ubicacion: "SRID=4326;POINT(-70.6345 -33.4372)",
        actualizado_en: "2026-12-20T00:00:00.000Z",
      },
      expect.objectContaining({ nombre: "Salvador", lineas: ["L1"] }),
    ]);
  });

  it("ignora la L7 y extensiones propuestas: sus estaciones no se cargan", () => {
    const filas = aFilasEstacion([
      estacion(1, "Baquedano", -33.4372, -70.6345),
      estacion(2, "Estación nueva", -33.41, -70.6),
      parada(10, -33.4373, -70.6346),
      parada(20, -33.4101, -70.6001),
      linea(100, "L1", [10]),
      linea(200, "L7", [20, 10]),
      linea(201, "6", [20], { construction: "subway" }),
    ]);
    expect(filas.map((f) => [f.nombre, f.lineas])).toEqual([["Baquedano", ["L1"]]]);
  });

  it("una parada lejana (> 350 m) no se asigna a ninguna estación", () => {
    const filas = aFilasEstacion([
      estacion(1, "Baquedano", -33.4372, -70.6345),
      parada(10, -33.45, -70.6345), // ~1,4 km
      linea(100, "L1", [10]),
    ]);
    expect(filas).toEqual([]);
  });
});
