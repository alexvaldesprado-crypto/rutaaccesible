import { readdir, readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  dividirSecciones,
  FichaInvalida,
  fragmentar,
  MAX_CARACTERES,
  parsearFicha,
  trocear,
} from "./fichas.js";

const CARPETA = new URL("../../../rag/documentos/", import.meta.url);

const cabecera = (extra = "") => `---
slug: prueba-ficha
titulo: "Ficha de prueba"
fuente_url: https://ejemplo.test/fuente
fecha_fuente: 2026-01-15
grupo: guia
revisado_el: 2026-12-19
${extra}---
`;

const CUERPO = `
# Ficha de prueba

Resumen de la ficha.

## ¿Primera pregunta?

Texto de la primera sección.

<!-- comentario que no se indexa -->

## Fuentes

- https://ejemplo.test/fuente
`;

describe("parsearFicha", () => {
  it("lee la cabecera y las secciones, y omite Fuentes, el título y los comentarios", () => {
    const f = parsearFicha("prueba-ficha.md", cabecera() + CUERPO);
    expect(f.cabecera).toMatchObject({ slug: "prueba-ficha", fecha_fuente: "2026-01-15" });
    expect(f.secciones).toEqual([
      { titulo: "Resumen", texto: "Resumen de la ficha." },
      { titulo: "¿Primera pregunta?", texto: "Texto de la primera sección." },
    ]);
  });

  it.each([
    ["[VERIFICAR]", "marcador de borrador [VERIFICAR]"],
    ["[COMPLETAR: algo]", "marcador de borrador [COMPLETAR"],
  ])("rechaza fichas con %s", (marcador, motivo) => {
    expect(() => parsearFicha("prueba-ficha.md", cabecera() + CUERPO + marcador)).toThrow(motivo);
  });

  it("rechaza un slug distinto del nombre del archivo", () => {
    expect(() => parsearFicha("otra.md", cabecera() + CUERPO)).toThrow("no coincide");
  });

  it("rechaza cabeceras incompletas o con URL no https, y dice qué campo falla", () => {
    const mala = cabecera().replace("https://ejemplo.test/fuente", "http://ejemplo.test");
    expect(() => parsearFicha("prueba-ficha.md", mala + CUERPO)).toThrow(/fuente_url/);
    expect(() => parsearFicha("prueba-ficha.md", CUERPO)).toThrow(FichaInvalida);
    const sinGrupo = cabecera().replace("grupo: guia\n", "");
    expect(() => parsearFicha("prueba-ficha.md", sinGrupo + CUERPO)).toThrow(/grupo/);
  });
});

describe("las 18 fichas de rag/documentos", () => {
  it("son válidas, sus slugs son únicos y cubren los 5 grupos de la spec", async () => {
    const nombres = (await readdir(CARPETA)).filter((n) => n.endsWith(".md"));
    const fichas = await Promise.all(
      nombres.map(async (n) => parsearFicha(n, await readFile(new URL(n, CARPETA), "utf8"))),
    );
    expect(fichas).toHaveLength(18);
    const grupos = fichas.map((f) => f.cabecera.grupo);
    expect(grupos.filter((g) => g === "normativa")).toHaveLength(4);
    expect(grupos.filter((g) => g === "ordenanza")).toHaveLength(4);
    expect(grupos.filter((g) => g === "guia")).toHaveLength(4);
    expect(grupos.filter((g) => g === "lugares")).toHaveLength(4);
    expect(grupos.filter((g) => g === "app")).toHaveLength(2);
    for (const f of fichas) {
      const frags = fragmentar(f);
      expect(frags.length).toBeGreaterThanOrEqual(3);
      expect(frags.every((x) => !x.contenido.includes("## Fuentes"))).toBe(true);
    }
  });
});

describe("trocear", () => {
  it("deja una sección corta en un solo trozo", () => {
    expect(trocear("Texto corto.")).toEqual(["Texto corto."]);
  });

  it("corta una sección larga en trozos ≤ máximo, con ~15 % de solapamiento", () => {
    const oraciones = Array.from({ length: 80 }, (_, i) => `Oración número ${i} de la prueba.`);
    const texto = oraciones.join(" ");
    const trozos = trocear(texto, 400);
    expect(trozos.length).toBeGreaterThan(1);
    expect(trozos.every((t) => t.length <= 400)).toBe(true);
    for (let i = 1; i < trozos.length; i++) {
      const previo = trozos[i - 1] ?? "";
      const inicio = (trozos[i] ?? "").slice(0, 20);
      expect(previo).toContain(inicio); // el trozo empieza dentro del anterior
    }
    // Todo el texto queda cubierto: la última oración está en el último trozo.
    expect(trozos.at(-1)).toContain("Oración número 79");
    expect(MAX_CARACTERES).toBe(2_000);
  });
});

describe("dividirSecciones y fragmentar", () => {
  it("antepone el título de la ficha y de la sección a cada fragmento", () => {
    const f = parsearFicha("prueba-ficha.md", cabecera() + CUERPO);
    expect(fragmentar(f)[1]?.contenido).toBe(
      "Ficha de prueba\n## ¿Primera pregunta?\n\nTexto de la primera sección.",
    );
    expect(dividirSecciones("## Vacía\n\n## Fuentes\nx")).toEqual([]);
  });
});
