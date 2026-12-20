import { describe, expect, it } from "vitest";
import { aFilasLugar, consultaLugares, tipoDe } from "./osm.js";

describe("lugares desde OSM (seed:lugares)", () => {
  it("una consulta por comuna, con su código DPA y los 5 tipos", () => {
    const q = consultaLugares("providencia");
    expect(q).toContain('["dpachile:id"="13123"]');
    for (const f of [
      '"leisure"="park"',
      '"amenity"~"^(restaurant|cafe)$"',
      '"amenity"~"^(bar|pub|',
      '"tourism"~',
      '"amenity"="fuel"',
    ]) {
      expect(q).toContain(f);
    }
  });

  it("clasifica por etiquetas", () => {
    expect(tipoDe({ amenity: "fuel" })).toBe("bencinera");
    expect(tipoDe({ amenity: "restaurant" })).toBe("restaurante");
    expect(tipoDe({ leisure: "park" })).toBe("parque");
    expect(tipoDe({ tourism: "museum" })).toBe("atractivo");
    expect(tipoDe({ tourism: "hotel" })).toBeNull();
    expect(tipoDe({ amenity: "cafe" })).toBe("restaurante");
    for (const amenity of ["bar", "pub", "nightclub", "cinema", "theatre", "arts_centre"])
      expect(tipoDe({ amenity })).toBe("entretencion");
    expect(tipoDe({ amenity: "bank" })).toBeNull();
  });

  it("arma filas únicas con el centro de las vías y descarta privados y anónimos", () => {
    const ahora = new Date("2026-12-19T12:00:00Z");
    const filas = aFilasLugar(
      [
        {
          type: "way",
          id: 1,
          center: { lat: -33.43, lon: -70.62 },
          tags: { leisure: "park", name: "Parque Inés de Suárez" },
        },
        {
          type: "node",
          id: 2,
          lat: -33.42,
          lon: -70.61,
          tags: { amenity: "fuel", brand: "Copec" },
        },
        { type: "node", id: 3, lat: -33.42, lon: -70.61, tags: { amenity: "fuel" } },
        { type: "node", id: 4, lat: -33.42, lon: -70.61, tags: { amenity: "restaurant" } },
        {
          type: "node",
          id: 5,
          lat: -33.42,
          lon: -70.61,
          tags: { leisure: "park", name: "Club", access: "private" },
        },
        {
          type: "node",
          id: 1,
          lat: -33.42,
          lon: -70.61,
          tags: { amenity: "restaurant", name: "X" },
        },
      ],
      "providencia",
      ahora,
    );
    expect(filas.map((f) => [f.osm_id, f.tipo, f.nombre])).toEqual([
      ["way/1", "parque", "Parque Inés de Suárez"],
      ["node/2", "bencinera", "Copec"],
      ["node/3", "bencinera", "Bencinera"],
      ["node/1", "restaurante", "X"],
    ]);
    expect(filas[0]).toMatchObject({
      comuna: "providencia",
      ubicacion: "SRID=4326;POINT(-70.62 -33.43)",
      actualizado_en: "2026-12-19T12:00:00.000Z",
    });
  });
});
