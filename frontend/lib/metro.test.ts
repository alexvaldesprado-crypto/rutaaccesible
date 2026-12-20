import { describe, expect, it } from "vitest";
import { COLOR_LINEA, LINEAS, masCercanas, pedirMetro, textoLineas } from "./metro";

const RED = [
  { nombre: "Los Leones", lineas: ["L1" as const, "L6" as const], lat: -33.42202, lng: -70.60856 },
  { nombre: "Pedro de Valdivia", lineas: ["L1" as const], lat: -33.42548, lng: -70.6138 },
  { nombre: "Baquedano", lineas: ["L1" as const, "L5" as const], lat: -33.4372, lng: -70.6345 },
];

describe("metro (frontend)", () => {
  it("ordena las estaciones más cercanas y descarta las lejanas", () => {
    const r = masCercanas(RED, { lat: -33.423, lng: -70.61 }, 3, 1_500);
    expect(r.map((e) => [e.nombre, e.distancia_m])).toEqual([
      ["Los Leones", 170],
      ["Pedro de Valdivia", 450],
    ]);
  });

  it("nombra las líneas para leerlas", () => {
    expect(textoLineas(["L1"])).toBe("Línea 1");
    expect(textoLineas(["L1", "L4A", "L6"])).toBe("Línea 1, Línea 4A y Línea 6");
  });

  it("cada línea tiene color de fondo y de texto", () => {
    for (const l of LINEAS) expect(COLOR_LINEA[l].fondo).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("pide la red sin datos de la persona y traduce errores", async () => {
    const urls: string[] = [];
    const ok = await pedirMetro(async (u) => {
      urls.push(String(u));
      return new Response(JSON.stringify({ estaciones: RED, total: 3, fuente: "openstreetmap" }));
    });
    expect(urls).toEqual(["/api/metro"]);
    expect(ok).toEqual({ ok: true, estaciones: RED });
    expect(await pedirMetro(async () => new Response(null, { status: 503 }))).toEqual({
      ok: false,
      fallo: "servidor",
    });
    expect(
      await pedirMetro(async () => {
        throw new Error("offline");
      }),
    ).toEqual({ ok: false, fallo: "sin_red" });
  });
});
