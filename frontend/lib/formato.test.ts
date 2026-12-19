import { describe, expect, it } from "vitest";
import { distancia, haceCuanto, PRESENTACION } from "./formato";

describe("formato", () => {
  it("distancia en m o km, en español de Chile", () => {
    expect(distancia(123)).toBe("a 120 m");
    expect(distancia(1_363)).toBe("a 1,4 km");
  });

  it("hace cuánto", () => {
    const ahora = Date.parse("2026-12-19T12:00:00Z");
    expect(haceCuanto("2026-12-19T11:59:40Z", ahora)).toBe("hace menos de 1 min");
    expect(haceCuanto("2026-12-19T11:48:00Z", ahora)).toBe("hace 12 min");
    expect(haceCuanto("2026-12-19T09:00:00Z", ahora)).toBe("hace 3 h");
    expect(haceCuanto("2026-12-18T12:00:00Z", ahora)).toBe("hace 1 día");
  });

  it("cada estado se distingue por forma o símbolo, no solo por color", () => {
    const firmas = Object.values(PRESENTACION).map((p) => `${p.forma}:${p.simbolo}`);
    expect(new Set(firmas).size).toBe(firmas.length);
  });
});
