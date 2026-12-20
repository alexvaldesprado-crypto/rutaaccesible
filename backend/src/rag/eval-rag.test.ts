import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { esCorrecta, leerCasos, parsearCsv } from "../../../eval/run_rag.js";
import { parsearFicha } from "./fichas.js";

const csv = () => readFile(new URL("../../../eval/preguntas_rag.csv", import.meta.url), "utf8");

describe("eval:rag", () => {
  it("parsea comillas, comas y comillas escapadas", () => {
    expect(parsearCsv('a,b\n1,"x, ""y"""\n')).toEqual([
      ["a", "b"],
      ["1", 'x, "y"'],
    ]);
  });

  it("preguntas_rag.csv tiene 10 casos y cada documento esperado es una ficha real", async () => {
    const casos = leerCasos(await csv());
    expect(casos).toHaveLength(10);
    expect(new Set(casos.map((c) => c.id)).size).toBe(10);
    for (const c of casos.filter((x) => x.documento_esperado)) {
      const ruta = new URL(`../../../rag/documentos/${c.documento_esperado}.md`, import.meta.url);
      const ficha = parsearFicha(`${c.documento_esperado}.md`, await readFile(ruta, "utf8"));
      expect(ficha.cabecera.slug).toBe(c.documento_esperado);
    }
    expect(casos.filter((c) => !c.documento_esperado)).toHaveLength(1);
  });

  it("correcta = juez aprueba y cita el documento esperado (o ninguno si está fuera de la guía)", () => {
    const caso = { id: "1", pregunta: "p", respuesta_esperada: "r", documento_esperado: "a" };
    expect(esCorrecta(caso, true, ["b", "a"])).toBe(true);
    expect(esCorrecta(caso, true, ["b"])).toBe(false);
    expect(esCorrecta(caso, false, ["a"])).toBe(false);
    const fuera = { ...caso, documento_esperado: "" };
    expect(esCorrecta(fuera, true, [])).toBe(true);
    expect(esCorrecta(fuera, true, ["a"])).toBe(false);
  });
});
