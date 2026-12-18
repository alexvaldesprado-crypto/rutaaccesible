import { describe, expect, it } from "vitest";
import { exito, fallo } from "./resultado.js";

describe("resultado", () => {
  it("exito envuelve los datos", () => {
    expect(exito({ a: 1 })).toEqual({ ok: true, datos: { a: 1 } });
  });

  it("fallo expone solo codigo y mensaje", () => {
    const r = fallo("no_encontrado", "La plaza no existe");
    expect(r).toEqual({
      ok: false,
      error: { codigo: "no_encontrado", mensaje: "La plaza no existe" },
    });
    expect(Object.keys(r.ok ? {} : r.error)).toEqual(["codigo", "mensaje"]);
  });
});
