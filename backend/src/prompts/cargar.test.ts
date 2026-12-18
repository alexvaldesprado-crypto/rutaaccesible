import { describe, expect, it } from "vitest";
import { cargarPrompt, NOMBRES_PROMPT, parsearPrompt } from "./cargar.js";

describe("prompts/", () => {
  it.each(NOMBRES_PROMPT)("%s tiene cabecera válida y cuerpo", async (nombre) => {
    const p = await cargarPrompt(nombre);
    expect(p.cabecera.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(p.cuerpo.length).toBeGreaterThan(100);
  });

  it.each(NOMBRES_PROMPT)("%s: si declara esquema, trae un ejemplo JSON válido", async (nombre) => {
    const p = await cargarPrompt(nombre);
    if (p.cabecera.esquema_salida === null) return;
    const ejemplo = /```json\n([\s\S]*?)\n```/.exec(p.cuerpo)?.[1];
    expect(ejemplo, "falta el bloque ```json de ejemplo").toBeDefined();
    const datos = JSON.parse(ejemplo ?? "") as Record<string, unknown>;
    const requeridos = (p.cabecera.esquema_salida["required"] ?? []) as string[];
    for (const campo of requeridos) expect(datos).toHaveProperty(campo);
  });

  it("los prompts de seguridad mencionan datos_externos", async () => {
    for (const n of ["01_system", "03_contenido", "06_evaluacion"] as const) {
      expect((await cargarPrompt(n)).cuerpo).toContain("datos_externos");
    }
  });

  it("rechaza un prompt sin cabecera o con versión inválida", () => {
    expect(() => parsearPrompt("01_system", "sin cabecera")).toThrow();
    expect(() =>
      parsearPrompt(
        "01_system",
        "---\nversion: uno\nfecha: 2026-12-18\nmodelo: x\nuso: y\nesquema_salida: null\n---\ncuerpo",
      ),
    ).toThrow();
  });
});
