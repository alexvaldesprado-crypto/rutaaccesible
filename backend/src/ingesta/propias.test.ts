import { describe, expect, it } from "vitest";
import { leerPlazasPropias, parsearCsv, uuidV5 } from "./propias.js";

const ENC = "codigo,comuna,lat,lng,direccion,capacidad,verificado_el";

describe("uuidV5", () => {
  it("coincide con el vector de prueba del RFC (namespace DNS)", () => {
    expect(uuidV5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe(
      "2ed6657d-e927-568b-95e1-2665a8aea6a2",
    );
  });
  it("es estable y distinto por código", () => {
    expect(uuidV5("propio:CC-01")).toBe(uuidV5("propio:CC-01"));
    expect(uuidV5("propio:CC-01")).not.toBe(uuidV5("propio:CC-02"));
  });
});

describe("parsearCsv", () => {
  it("respeta comillas, comas internas, comillas escapadas y CRLF", () => {
    expect(parsearCsv('a,b\r\n"x, y","di ""hola"""\r\n\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'di "hola"'],
    ]);
  });
});

describe("leerPlazasPropias", () => {
  it("convierte filas válidas con id estable y verificado=true", () => {
    const { filas, errores } = leerPlazasPropias(
      `${ENC}\nCC-01,providencia,-33.41772,-70.60681,"Av. Ejemplo 1, acceso norte",2,2026-12-19\n`,
    );
    expect(errores).toEqual([]);
    expect(filas).toEqual([
      {
        id: uuidV5("propio:CC-01"),
        comuna: "providencia",
        ubicacion: "SRID=4326;POINT(-70.60681 -33.41772)",
        direccion: "Av. Ejemplo 1, acceso norte",
        capacidad: 2,
        fuente: "propio",
        verificado: true,
        actualizado_en: "2026-12-19T12:00:00.000Z",
      },
    ]);
  });

  it("un CSV solo con encabezado no produce filas ni errores", () => {
    expect(leerPlazasPropias(`${ENC}\n`)).toEqual({ filas: [], errores: [] });
  });

  it("reporta cada error con su línea", () => {
    const { filas, errores } = leerPlazasPropias(
      [
        ENC,
        "A1,providencia,-70.6,-33.4,Calle invertida,1,2026-12-19", // lat/lng invertidas
        "A2,vitacura,-33.40,-70.58,Fuera del alcance,1,2026-12-19",
        "A3,nunoa,-33.45,-70.59,Calle ok,0,2026-12-19",
        "A4,nunoa,-33.45,-70.59,Calle ok,1,19-12-2026",
        "A5,nunoa,-33.45,-70.59,Calle ok,1,2026-12-19",
        "A5,nunoa,-33.45,-70.59,Repetido,1,2026-12-19",
      ].join("\n"),
    );
    expect(filas.map((f) => f.direccion)).toEqual(["Calle ok"]);
    expect(errores).toHaveLength(5);
    expect(errores[0]).toMatch(/^Línea 2: .*lat/);
    expect(errores[1]).toMatch(/^Línea 3: comuna/);
    expect(errores[2]).toMatch(/^Línea 4: capacidad/);
    expect(errores[3]).toMatch(/^Línea 5: verificado_el/);
    expect(errores[4]).toBe("Línea 7: codigo A5 repetido");
  });

  it("rechaza un encabezado distinto", () => {
    expect(leerPlazasPropias("codigo,lat,lng\n").errores[0]).toMatch(/encabezado/);
  });
});
