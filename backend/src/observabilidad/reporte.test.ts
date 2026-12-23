import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  eventosDeLinea,
  generarReporte,
  percentil,
  revisarPrivacidad,
  type Evento,
} from "./reporte.js";

const turno = (x: Partial<Evento>): Evento => ({
  evento: "turno_agente",
  ok: true,
  intencion: "estacionamiento",
  iteraciones: 1,
  tokens_entrada: 10,
  tokens_salida: 100,
  tokens_cache_lectura: 900,
  tokens_cache_escritura: 90,
  costo_usd: 0.01,
  latencia_ms: 5000,
  resultado: "original",
  ...x,
});

describe("reporte de observabilidad", () => {
  it("lee eventos propios y los que vienen envueltos por vercel logs --json", () => {
    const propio = JSON.stringify({ evento: "tool", nombre: "buscar_metro", ok: true });
    const vercel = JSON.stringify({ type: "log", data: { message: `${propio}\notra cosa` } });
    const plano = JSON.stringify({ message: propio });
    expect(eventosDeLinea(propio)).toHaveLength(1);
    expect(eventosDeLinea(vercel)).toEqual([{ evento: "tool", nombre: "buscar_metro", ok: true }]);
    expect(eventosDeLinea(plano)).toHaveLength(1);
    expect(eventosDeLinea("texto libre")).toEqual([]);
    expect(eventosDeLinea(JSON.stringify({ type: "summary" }))).toEqual([]);
  });

  it("percentiles por rango más cercano", () => {
    expect(percentil([], 50)).toBeNull();
    expect(percentil([5, 1, 3], 50)).toBe(3);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  });

  it("agrega turnos, caché, costo, evaluador, LLM, tools y errores", () => {
    const r = generarReporte([
      turno({ latencia_ms: 4000 }),
      turno({ latencia_ms: 9000, resultado: "regenerada", intencion: "guia" }),
      {
        evento: "llm",
        etiqueta: "router",
        modelo: "claude-haiku-5-5",
        ok: true,
        latencia_ms: 800,
        costo_usd: 0.0004,
      },
      { evento: "tool", nombre: "buscar_lugares", ok: false, latencia_ms: 90 },
      { evento: "error_llm", etiqueta: "router" },
    ]);
    expect(r.turnos).toMatchObject({ total: 2, ok: 2, latencia_ms: { p50: 4000, p95: 9000 } });
    expect(r.turnos.tokens).toEqual({
      entrada: 20,
      salida: 200,
      cache_lectura: 1800,
      cache_escritura: 180,
    });
    expect(r.turnos.proporcion_cache).toBe(0.9);
    expect(r.turnos.costo_usd).toEqual({ total: 0.02, promedio_por_turno: 0.01 });
    expect(r.turnos.resultados_evaluador).toEqual({ original: 1, regenerada: 1 });
    expect(r.llm["router · claude-haiku-5-5"]).toEqual({
      llamadas: 1,
      ok: 1,
      latencia_p50_ms: 800,
      costo_usd: 0.0004,
    });
    expect(r.tools["buscar_lugares"]).toEqual({ llamadas: 1, ok: 0, latencia_p50_ms: 90 });
    expect(r.errores).toEqual({ error_llm: 1 });
  });

  it("privacidad (regla 6): detecta coordenadas exactas y campos personales", () => {
    expect(
      revisarPrivacidad([{ evento: "buscar_estacionamientos", lat: -33.415, lng: -70.584 }]),
    ).toEqual([]);
    expect(revisarPrivacidad([{ evento: "x", lat: -33.41523 }])).toHaveLength(1);
    expect(revisarPrivacidad([{ evento: "x", detalle: "en -33.41523,-70.58411" }])).toHaveLength(1);
    expect(revisarPrivacidad([{ evento: "x", mensaje: "hola" }])).toHaveLength(1);
  });

  it("la evidencia versionada de producción cumple la regla 6 y tiene turnos del agente", () => {
    const archivo = resolve(
      import.meta.dirname,
      "../../../eval/resultados/observabilidad-eventos-2026-12-23.jsonl",
    );
    const eventos = readFileSync(archivo, "utf8").split("\n").flatMap(eventosDeLinea);
    expect(revisarPrivacidad(eventos)).toEqual([]);
    const r = generarReporte(eventos);
    expect(r.turnos.total).toBeGreaterThanOrEqual(10);
    expect(Object.keys(r.tools).length).toBeGreaterThanOrEqual(4);
  });
});
