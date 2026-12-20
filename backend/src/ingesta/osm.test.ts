import { describe, expect, it } from "vitest";
import {
  aFila,
  aFilaPublica,
  aFilas,
  aFilasPublicas,
  capacidadPcd,
  consultaOverpass,
  consultaPublicos,
  type ElementoOsm,
} from "./osm.js";

const ahora = new Date("2026-12-19T12:00:00Z");
const nodo = (tags: Record<string, string>, extra: Partial<ElementoOsm> = {}): ElementoOsm => ({
  type: "node",
  id: 1,
  lat: -33.42,
  lon: -70.6,
  tags,
  ...extra,
});

describe("consultaOverpass", () => {
  it("filtra por código DPA y por las etiquetas de la spec", () => {
    const q = consultaOverpass("nunoa");
    expect(q).toContain('"dpachile:id"="13120"');
    expect(q).toContain('nwr["parking_space"="disabled"]');
    expect(q).toContain('nwr["amenity"="parking"]["capacity:disabled"]');
    expect(q).toContain("out center tags;");
  });
});

describe("capacidadPcd", () => {
  it.each([
    [{ "capacity:disabled": "3" }, 3],
    [{ "capacity:disabled": "yes" }, 1],
    [{ "capacity:disabled": "no" }, null],
    [{ "capacity:disabled": "0" }, null],
    [{ parking_space: "disabled" }, 1],
    [{ parking_space: "disabled", capacity: "2" }, 2],
  ])("%j → %s", (tags, esperado) => {
    expect(capacidadPcd(tags)).toBe(esperado);
  });
});

describe("aFila", () => {
  it("arma la fila con osm_id, EWKT y dirección", () => {
    const fila = aFila(
      nodo({ "capacity:disabled": "2", "addr:street": "Av. Ejemplo", "addr:housenumber": "123" }),
      "providencia",
      ahora,
    );
    expect(fila).toEqual({
      osm_id: "node/1",
      comuna: "providencia",
      ubicacion: "SRID=4326;POINT(-70.6 -33.42)",
      direccion: "Av. Ejemplo 123",
      capacidad: 2,
      categoria: "reservado",
      cupos_totales: null,
      fuente: "osm",
      verificado: false,
      actualizado_en: "2026-12-19T12:00:00.000Z",
    });
  });

  it("usa el centro de ways y relations", () => {
    const fila = aFila(
      {
        type: "way",
        id: 9,
        center: { lat: -33.45, lon: -70.65 },
        tags: { "capacity:disabled": "1" },
      },
      "santiago",
    );
    expect(fila?.osm_id).toBe("way/9");
    expect(fila?.ubicacion).toBe("SRID=4326;POINT(-70.65 -33.45)");
  });

  it("descarta accesos privados, sin coordenadas o sin plazas PcD", () => {
    expect(aFila(nodo({ "capacity:disabled": "1", access: "private" }), "nunoa")).toBeNull();
    expect(aFila(nodo({ "capacity:disabled": "no" }), "nunoa")).toBeNull();
    expect(aFila({ type: "way", id: 2, tags: { "capacity:disabled": "1" } }, "nunoa")).toBeNull();
  });

  it("acepta accesos permit, permissive o customers", () => {
    for (const access of ["permit", "permissive", "customers", "yes"]) {
      expect(aFila(nodo({ "capacity:disabled": "1", access }), "las_condes")).not.toBeNull();
    }
  });
});

describe("aFilas", () => {
  it("deduplica por osm_id", () => {
    const filas = aFilas(
      [nodo({ "capacity:disabled": "1" }), nodo({ "capacity:disabled": "2" })],
      "santiago",
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]?.capacidad).toBe(2);
  });
});

describe("estacionamientos de uso público", () => {
  const ahora = new Date("2026-12-20T12:00:00Z");
  const recinto = (tags: Record<string, string>, id = 7): ElementoOsm => ({
    type: "way",
    id,
    center: { lat: -33.417, lon: -70.6 },
    tags: { amenity: "parking", ...tags },
  });

  it("la consulta excluye privados, de calle y los que ya tienen cupos reservados", () => {
    const q = consultaPublicos("las_condes");
    expect(q).toContain('"dpachile:id"="13114"');
    expect(q).toContain('[!"capacity:disabled"]');
    expect(q).toContain("private");
    expect(q).toContain("street_side");
  });

  it("estima los cupos reservados con la tabla de la norma según el total", () => {
    const fila = aFilaPublica(
      recinto({ name: "Estacionamiento Mall", capacity: "450", access: "customers" }),
      "las_condes",
      ahora,
    );
    expect(fila).toMatchObject({
      osm_id: "way/7",
      categoria: "publico",
      capacidad: 5,
      cupos_totales: 450,
      direccion: "Estacionamiento Mall",
      verificado: false,
    });
  });

  it("sin total conocido asume el mínimo legal: 1 cupo", () => {
    expect(aFilaPublica(recinto({}), "santiago", ahora)).toMatchObject({
      capacidad: 1,
      cupos_totales: null,
    });
  });

  it("descarta privados y no repite los que ya son reservados", () => {
    expect(aFilaPublica(recinto({ access: "private" }), "santiago", ahora)).toBeNull();
    const filas = aFilasPublicas(
      [recinto({}, 1), recinto({}, 2), recinto({ access: "residents" }, 3)],
      "santiago",
      new Set(["way/1"]),
      ahora,
    );
    expect(filas.map((f) => f.osm_id)).toEqual(["way/2"]);
  });
});
