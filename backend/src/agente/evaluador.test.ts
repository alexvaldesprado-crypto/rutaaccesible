import { describe, expect, it, vi } from "vitest";
import type { Llm } from "../llm/llm.js";
import { evaluar, type EntradaEvaluacion } from "./evaluador.js";

const entrada: EntradaEvaluacion = {
  pregunta: "¿Hay estacionamientos?",
  historial: "",
  datosTools: [],
  respuesta: "No encontré.",
  sesionIniciada: false,
  propuestaCreada: false,
};

function llm(...respuestas: unknown[]): Llm {
  const json = vi.fn();
  for (const r of respuestas) json.mockResolvedValueOnce(r);
  return { json } as unknown as Llm;
}

describe("evaluar", () => {
  it("reintenta una vez si la salida no calza con el esquema", async () => {
    const l = llm(
      { ok: false, fallo: "invalido" },
      { ok: true, datos: { aprobado: true, puntaje: 9, problemas: [] } },
    );
    expect(await evaluar(entrada, { llm: l, sistema: "S" })).toEqual({
      aprobado: true,
      puntaje: 9,
      problemas: [],
    });
    expect(l.json).toHaveBeenCalledTimes(2);
  });

  it("no reintenta un rechazo y devuelve null", async () => {
    const l = llm({ ok: false, fallo: "rechazado" });
    expect(await evaluar(entrada, { llm: l, sistema: "S" })).toBeNull();
    expect(l.json).toHaveBeenCalledTimes(1);
  });

  it("recorta problemas largos o numerosos en vez de descartar el veredicto", async () => {
    const l = llm({
      ok: true,
      datos: {
        aprobado: false,
        puntaje: 3,
        problemas: Array.from({ length: 10 }, () => "x".repeat(300)),
      },
    });
    const v = await evaluar(entrada, { llm: l, sistema: "S" });
    expect(v?.problemas).toHaveLength(8);
    expect(v?.problemas[0]).toHaveLength(200);
  });
});
