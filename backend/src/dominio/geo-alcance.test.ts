import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FUENTE_COMUNAS } from "./comunas-fuente.js";
import { COMUNAS, DATOS_COMUNAS } from "./comunas.generado.js";
import { comunaDe, dentroDelAlcance } from "./geo-alcance.js";

const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), "utf8");

/** Punto de un EWKB hexadecimal de PostGIS (Point con SRID 4326). */
function puntoWkb(hex: string): { lat: number; lng: number } {
  const b = Buffer.from(hex, "hex");
  return { lng: b.readDoubleLE(9), lat: b.readDoubleLE(17) };
}

/** Ubicaciones de un CSV de eval/datos: el único campo EWKB de punto de cada fila. */
function ubicaciones(csv: string): { lat: number; lng: number }[] {
  return csv
    .trim()
    .split("\n")
    .map((f) => f.match(/0101000020E6100000[0-9A-F]{32}/)?.[0])
    .filter((h): h is string => h !== undefined)
    .map(puntoWkb);
}

describe("alcance geográfico", () => {
  it("la fuente y el archivo generado tienen las mismas comunas", () => {
    expect([...COMUNAS]).toEqual(FUENTE_COMUNAS.map((c) => c.slug));
    for (const c of COMUNAS)
      expect(DATOS_COMUNAS[c].limites.flat().length).toBeGreaterThanOrEqual(4);
  });

  it("el frontend usa exactamente los mismos datos y la misma geometría", () => {
    expect(leer("../../../frontend/lib/comunas.generado.ts")).toBe(leer("./comunas.generado.ts"));
    const sinImport = (s: string) =>
      s
        .split("\n")
        .filter((l) => !l.startsWith("//") && !l.startsWith("import "))
        .join("\n");
    expect(sinImport(leer("../../../frontend/lib/geo-alcance.ts"))).toBe(
      sinImport(leer("./geo-alcance.ts")),
    );
  });

  it("el lugar conocido de cada comuna cae en su comuna", () => {
    for (const c of COMUNAS) {
      const { lat, lng } = DATOS_COMUNAS[c].lugar;
      expect(comunaDe(lat, lng)).toBe(c);
    }
  });

  it("fuera del alcance: otra ciudad y lejos del límite", () => {
    expect(dentroDelAlcance(-33.045, -71.62)).toBe(false); // Valparaíso
    expect(dentroDelAlcance(33.4378, 70.6505)).toBe(false); // coordenadas invertidas
  });

  it("margen en el borde: ~90 m afuera cuenta; ~900 m afuera no", () => {
    // Vértice más al oriente de Las Condes: al este no hay otra comuna del alcance.
    const [lng, lat] = DATOS_COMUNAS.las_condes.limites
      .flat()
      .reduce((a, b) => (b[0] > a[0] ? b : a));
    expect(comunaDe(lat, lng + 0.001)).toBe("las_condes");
    expect(comunaDe(lat, lng + 0.01)).toBeNull();
  });

  it("los estacionamientos de la copia de datos quedan todos dentro", () => {
    const puntos = ubicaciones(leer("../../../eval/datos/estacionamientos.csv"));
    expect(puntos.length).toBeGreaterThan(500);
    expect(puntos.filter((p) => !dentroDelAlcance(p.lat, p.lng))).toEqual([]);
  });

  it("los lugares también, salvo parques grandes cuyo centro cae al otro lado del límite", () => {
    // P. ej., el Parque Metropolitano: OSM lo incluye en Providencia porque la cruza, pero su
    // centro queda en Recoleta. Son casos aislados (≤ 0,1 %).
    const puntos = ubicaciones(leer("../../../eval/datos/lugares.csv"));
    expect(puntos.length).toBeGreaterThan(3_000);
    const fuera = puntos.filter((p) => !dentroDelAlcance(p.lat, p.lng));
    expect(fuera.length).toBeLessThanOrEqual(Math.ceil(puntos.length * 0.001));
  });
});
