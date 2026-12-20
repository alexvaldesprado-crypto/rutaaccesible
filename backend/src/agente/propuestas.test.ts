import { describe, expect, it } from "vitest";
import {
  clavePropuesta,
  propuestasEnMemoria,
  propuestasUpstash,
  TTL_PROPUESTA_S,
} from "./propuestas.js";

const p = {
  sesion_id: "s",
  usuario_id: "00000000-0000-4000-8000-0000000000bb",
  estacionamiento_id: "00000000-0000-4000-8000-0000000000aa",
  estado: "libre" as const,
};

describe("propuestas de reporte", () => {
  it("token de un solo uso y que vence a los 5 minutos", async () => {
    let t = 0;
    const almacen = propuestasEnMemoria(() => t);
    const token = await almacen.crear(p);
    expect(await almacen.consumir(token)).toEqual(p);
    expect(await almacen.consumir(token)).toBeNull();
    const otro = await almacen.crear(p);
    t = TTL_PROPUESTA_S * 1_000 + 1;
    expect(await almacen.consumir(otro)).toBeNull();
  });

  it("la clave sigue spec.md §7", () => {
    expect(clavePropuesta("abc")).toBe("confirmacion:abc");
  });

  it("sin Redis configurado falla cerrado: no crea propuestas", async () => {
    await expect(propuestasUpstash(() => undefined).crear(p)).rejects.toThrow();
  });
});
