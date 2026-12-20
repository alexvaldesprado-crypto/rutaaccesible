import { describe, expect, it, vi } from "vitest";
import { crearApp } from "../crear-app.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { EjecutarTurno } from "./ruta-chat.js";

const SESION = "11111111-1111-4111-8111-111111111111";
const USUARIO = "00000000-0000-4000-8000-0000000000bb";

function app(cambios: Parameters<typeof depsDePrueba>[0] = {}) {
  return crearApp(
    depsDePrueba({
      verificarToken: async (t) => (t === "jwt-valido" ? { id: USUARIO, anonimo: true } : null),
      ...cambios,
    }),
  );
}
const post = (a: ReturnType<typeof app>, cuerpo: unknown, jwt?: string) =>
  a.request("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify(cuerpo),
  });

describe("POST /api/chat", () => {
  it("transmite los eventos del turno como SSE", async () => {
    const res = await post(app(), { sesion_id: SESION, mensaje: "Hola" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const cuerpo = await res.text();
    expect(cuerpo).toContain('event: token\ndata: {"texto":"Hola."}');
    expect(cuerpo).toContain("event: fin");
  });

  it("el usuario sale del JWT verificado, nunca del cuerpo", async () => {
    const turno = vi.fn<EjecutarTurno>(async () => undefined);
    await post(
      app({ turnoChat: turno }),
      { sesion_id: SESION, mensaje: "Repórtalo", usuario_id: "otro" },
      "jwt-valido",
    );
    expect(turno.mock.calls[0]?.[0]).toMatchObject({
      usuarioId: USUARIO,
      sesionId: SESION,
      mensaje: "Repórtalo",
    });
    await post(app({ turnoChat: turno }), { sesion_id: SESION, mensaje: "Hola" });
    expect(turno.mock.calls[1]?.[0]).toMatchObject({ usuarioId: null });
  });

  it("un JWT inválido es 401 (no se degrada en silencio a sin sesión)", async () => {
    expect((await post(app(), { sesion_id: SESION, mensaje: "Hola" }, "jwt-falso")).status).toBe(
      401,
    );
  });

  it.each([
    {},
    { sesion_id: "x", mensaje: "Hola" },
    { sesion_id: SESION, mensaje: "" },
    { sesion_id: SESION, mensaje: "x".repeat(1_001) },
  ])("rechaza cuerpos inválidos: %j", async (cuerpo) => {
    expect((await post(app(), cuerpo)).status).toBe(400);
  });

  it("aplica el límite por sesión con Retry-After", async () => {
    const lleno = async () => ({ permitido: false, restante: 0, reinicioMs: Date.now() + 30_000 });
    const res = await post(app({ limiteChatMinuto: lleno }), {
      sesion_id: SESION,
      mensaje: "Hola",
    });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(
      (await post(app({ limiteChatDia: lleno }), { sesion_id: SESION, mensaje: "Hola" })).status,
    ).toBe(429);
  });
});
