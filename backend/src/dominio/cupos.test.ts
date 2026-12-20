import { describe, expect, it } from "vitest";
import { cuposReservadosExigidos } from "./cupos.js";

describe("cuposReservadosExigidos (Ley 20.422 / OGUC 2.4.2)", () => {
  it.each([
    [1, 1],
    [20, 1],
    [21, 2],
    [50, 2],
    [51, 3],
    [200, 3],
    [201, 4],
    [400, 4],
    [401, 5],
    [500, 5],
    [501, 6],
    [600, 6],
    [1250, 13],
  ])("%i cupos totales → %i reservados", (total, esperado) => {
    expect(cuposReservadosExigidos(total)).toBe(esperado);
  });
  it("sin total conocido no inventa un número", () => {
    expect(cuposReservadosExigidos(null)).toBeNull();
    expect(cuposReservadosExigidos(0)).toBeNull();
    expect(cuposReservadosExigidos(Number.NaN)).toBeNull();
  });
});
