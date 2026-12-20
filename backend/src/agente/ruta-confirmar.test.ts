import { describe, expect, it, vi } from "vitest";
import { crearApp } from "../crear-app.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { RepositorioReportes } from "../reportes/repositorio.js";
import { propuestasEnMemoria } from "./propuestas.js";

const ID = "00000000-0000-4000-8000-0000000000aa";
const DUENO = "00000000-0000-4000-8000-0000000000bb";
const OTRO = "00000000-0000-4000-8000-0000000000cc";
const SESION = "11111111-1111-4111-8111-111111111111";

async function preparar() {
  const propuestas = propuestasEnMemoria();
  const token = await propuestas.crear({
    sesion_id: SESION,
    usuario_id: DUENO,
    estacionamiento_id: ID,
    estado: "ocupado",
  });
  const crear = vi.fn<RepositorioReportes["crear"]>(async (_u, d) => ({
    tipo: "creado",
    reporte: {
      id: "00000000-0000-4000-8000-0000000000dd",
      estacionamiento_id: d.estacionamiento_id,
      estado: d.estado,
      creado_en: "2026-12-20T12:00:00Z",
      expira_en: "2026-12-20T12:45:00Z",
    },
  }));
  const app = crearApp(
    depsDePrueba({
      propuestas,
      reportes: { crear },
      verificarToken: async (t) =>
        t === "jwt-dueno"
          ? { id: DUENO, anonimo: true }
          : t === "jwt-otro"
            ? { id: OTRO, anonimo: true }
            : null,
    }),
  );
  const confirmar = (cuerpo: object, jwt: string | null = "jwt-dueno") =>
    app.request("/api/agent/confirm", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify(cuerpo),
    });
  return { token, crear, confirmar };
}

describe("POST /api/agent/confirm (único punto de escritura del agente)", () => {
  it("confirmar con el JWT y la sesión del dueño inserta el reporte una sola vez", async () => {
    const { token, crear, confirmar } = await preparar();
    const res = await confirmar({ sesion_id: SESION, token, decision: "confirmar" });
    expect(res.status).toBe(201);
    expect(crear).toHaveBeenCalledWith(DUENO, {
      estacionamiento_id: ID,
      estado: "ocupado",
      idempotency_key: `agente:${token}`,
    });
    const otra = await confirmar({ sesion_id: SESION, token, decision: "confirmar" });
    expect(otra.status).toBe(410); // token de un uso
    expect(crear).toHaveBeenCalledTimes(1);
  });

  it("sin JWT: 401 y la propuesta sigue pendiente", async () => {
    const { token, crear, confirmar } = await preparar();
    expect(
      (await confirmar({ sesion_id: SESION, token, decision: "confirmar" }, null)).status,
    ).toBe(401);
    expect(crear).not.toHaveBeenCalled();
    expect((await confirmar({ sesion_id: SESION, token, decision: "confirmar" })).status).toBe(201);
  });

  it("otro usuario u otra sesión: 403 y no se escribe nada", async () => {
    const a = await preparar();
    expect(
      (await a.confirmar({ sesion_id: SESION, token: a.token, decision: "confirmar" }, "jwt-otro"))
        .status,
    ).toBe(403);
    const b = await preparar();
    expect(
      (
        await b.confirmar({
          sesion_id: "22222222-2222-4222-8222-222222222222",
          token: b.token,
          decision: "confirmar",
        })
      ).status,
    ).toBe(403);
    expect(a.crear).not.toHaveBeenCalled();
    expect(b.crear).not.toHaveBeenCalled();
  });

  it("cancelar consume el token sin escribir", async () => {
    const { token, crear, confirmar } = await preparar();
    const res = await confirmar({ sesion_id: SESION, token, decision: "cancelar" });
    expect(await res.json()).toEqual({ ok: true, decision: "cancelar" });
    expect(crear).not.toHaveBeenCalled();
    expect((await confirmar({ sesion_id: SESION, token, decision: "confirmar" })).status).toBe(410);
  });

  it("token inventado o cuerpo inválido", async () => {
    const { confirmar } = await preparar();
    expect(
      (
        await confirmar({
          sesion_id: SESION,
          token: "33333333-3333-4333-8333-333333333333",
          decision: "confirmar",
        })
      ).status,
    ).toBe(410);
    expect((await confirmar({ sesion_id: SESION, token: "x", decision: "confirmar" })).status).toBe(
      400,
    );
    expect(
      (
        await confirmar({
          sesion_id: SESION,
          token: "33333333-3333-4333-8333-333333333333",
          decision: "forzar",
        })
      ).status,
    ).toBe(400);
  });
});
