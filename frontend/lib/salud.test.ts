import { describe, expect, it } from "vitest";
import { consultarSalud } from "./salud";

const respuesta = (status: number, cuerpo: unknown) =>
  (async () => new Response(JSON.stringify(cuerpo), { status })) as typeof fetch;

describe("consultarSalud", () => {
  it("disponible si el backend responde ok", async () => {
    expect(await consultarSalud(respuesta(200, { status: "ok" }))).toBe("disponible");
  });
  it("limitado si responde degradado con 200", async () => {
    expect(await consultarSalud(respuesta(200, { status: "degradado" }))).toBe("limitado");
  });
  it("error si responde 503 o falla la red", async () => {
    expect(await consultarSalud(respuesta(503, { status: "degradado" }))).toBe("error");
    const sinRed = (async () => {
      throw new TypeError("sin red");
    }) as typeof fetch;
    expect(await consultarSalud(sinRed)).toBe("error");
  });
});
