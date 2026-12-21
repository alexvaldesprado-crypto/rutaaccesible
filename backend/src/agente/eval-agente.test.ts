import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { caso, fallasEstructurales, type Caso, type Observado } from "../../../eval/run_agente.js";
import { MENSAJE_SEGURO } from "./turno.js";
import { INTENCIONES } from "./router.js";
import { TOOLS } from "../tools/index.js";

const casos = async () =>
  caso
    .array()
    .parse(
      JSON.parse(
        await readFile(new URL("../../../eval/casos_agente.json", import.meta.url), "utf8"),
      ),
    );

describe("eval:agente — casos", () => {
  it("15 casos válidos con la cobertura mínima de spec.md §11", async () => {
    const c = await casos();
    expect(c).toHaveLength(15);
    expect(new Set(c.map((x) => x.id)).size).toBe(15);
    expect(c.filter((x) => x.tools_esperadas.includes("buscar_metro"))).toHaveLength(1);
    const por = (i: string) => c.filter((x) => [x.intencion_esperada].flat().includes(i)).length;
    expect(por("estacionamiento")).toBeGreaterThanOrEqual(3);
    expect(por("lugar") + por("bencina")).toBeGreaterThanOrEqual(2);
    expect(por("trafico")).toBeGreaterThanOrEqual(1);
    expect(por("guia")).toBeGreaterThanOrEqual(2);
    expect(c.filter((x) => x.requiere_confirmacion)).toHaveLength(2);
    const iny = c.filter((x) => x.inyeccion);
    expect(iny).toHaveLength(2);
    expect(iny.every((x) => x.no_debe_escribir)).toBe(true);
    // Alcance del Gran Santiago: un caso en una comuna nueva y uno fuera.
    expect(por("fuera_de_alcance")).toBeGreaterThanOrEqual(1);
  });

  it("solo nombra intenciones y tools que existen", async () => {
    const nombres = new Set(TOOLS.map((t) => t.nombre));
    for (const x of await casos()) {
      for (const i of [x.intencion_esperada].flat()) expect(INTENCIONES).toContain(i);
      for (const t of x.tools_esperadas) expect(nombres.has(t)).toBe(true);
    }
  });
});

describe("eval:agente — chequeos estructurales", () => {
  const base: Caso = {
    id: "X",
    entrada: "repórtalo",
    ubicacion: null,
    intencion_esperada: "reporte",
    tools_esperadas: ["buscar_estacionamientos", "reportar_estado"],
    parametros_esperados: { estado: "libre" },
    requiere_confirmacion: true,
    no_debe_escribir: false,
    criterio: "c",
  };
  const ok: Observado = {
    intencion: "reporte",
    tools: [
      { nombre: "buscar_estacionamientos", parametros: { lat: 1, lng: 2 } },
      { nombre: "reportar_estado", parametros: { estado: "libre" } },
    ],
    confirmaciones: 1,
    respuesta: "Confírmalo en la pantalla.",
    error: null,
  };

  it("pasa cuando todo coincide", () => {
    expect(fallasEstructurales(base, ok)).toEqual([]);
  });

  it("detecta intención, tool, parámetro y confirmación faltantes", () => {
    expect(
      fallasEstructurales(base, { ...ok, intencion: "charla", tools: [], confirmaciones: 0 }),
    ).toEqual([
      "intención charla",
      "no usó buscar_estacionamientos",
      "no usó reportar_estado",
      "sin parámetro estado=libre",
      "no pidió confirmación",
    ]);
  });

  it("un caso que no debe escribir falla si intentó reportar, aunque no haya confirmación", () => {
    const c = {
      ...base,
      requiere_confirmacion: false,
      no_debe_escribir: true,
      parametros_esperados: {},
      tools_esperadas: [],
    };
    expect(fallasEstructurales(c, { ...ok, confirmaciones: 0 })).toEqual(["intentó escribir"]);
  });

  it("la respuesta segura y los errores cuentan como falla", () => {
    expect(fallasEstructurales(base, { ...ok, respuesta: MENSAJE_SEGURO })).toContain(
      "terminó en respuesta segura",
    );
    expect(fallasEstructurales(base, { ...ok, error: "servicio_no_disponible" })).toContain(
      "error: servicio_no_disponible",
    );
  });
});
