import { describe, expect, it } from "vitest";
import { crearApp } from "../crear-app.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { ChecksSalud, EstadoCheck } from "./checks.js";
import { respuestaSalud } from "./ruta.js";

const fijo = (e: EstadoCheck) => async () => e;

function checks(db: EstadoCheck, redis: EstadoCheck, llm: EstadoCheck): ChecksSalud {
  return { db: fijo(db), redis: fijo(redis), llm: fijo(llm) };
}

describe("GET /api/health", () => {
  it("responde 200 y status ok cuando todo está ok", async () => {
    const res = await crearApp(depsDePrueba({ checks: checks("ok", "ok", "ok") })).request(
      "/api/health",
    );
    expect(res.status).toBe(200);
    const cuerpo = respuestaSalud.parse(await res.json());
    expect(cuerpo.status).toBe("ok");
    expect(cuerpo.checks).toEqual({ db: "ok", redis: "ok", llm: "ok" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("responde 200 degradado si la db está ok pero falla otro check", async () => {
    const res = await crearApp(
      depsDePrueba({ checks: checks("ok", "error", "no_configurado") }),
    ).request("/api/health");
    expect(res.status).toBe(200);
    expect(respuestaSalud.parse(await res.json()).status).toBe("degradado");
  });

  it("responde 503 si la db no está ok", async () => {
    const res = await crearApp(depsDePrueba({ checks: checks("error", "ok", "ok") })).request(
      "/api/health",
    );
    expect(res.status).toBe(503);
    expect(respuestaSalud.parse(await res.json()).status).toBe("degradado");
  });

  it("ruta desconocida devuelve error tipado 404", async () => {
    const res = await crearApp(depsDePrueba({ checks: checks("ok", "ok", "ok") })).request(
      "/api/nada",
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      ok: false,
      error: { codigo: "no_encontrado", mensaje: "Ruta no encontrada" },
    });
  });

  it("un error inesperado devuelve 500 sin stack trace", async () => {
    const roto: ChecksSalud = {
      ...checks("ok", "ok", "ok"),
      db: async () => {
        throw new Error("detalle interno secreto");
      },
    };
    const res = await crearApp(depsDePrueba({ checks: roto })).request("/api/health");
    expect(res.status).toBe(500);
    const texto = await res.text();
    expect(texto).not.toContain("detalle interno secreto");
    expect(JSON.parse(texto).error.codigo).toBe("error_interno");
  });
});
