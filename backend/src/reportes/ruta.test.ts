import { afterEach, describe, expect, it, vi } from "vitest";
import type { Usuario } from "../auth/jwt.js";
import { crearApp } from "../crear-app.js";
import { ErrorBase } from "../datos/supabase.js";
import type { Limitador } from "../limite/limitador.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { ReportePublico } from "./esquemas.js";
import type { RepositorioReportes, ResultadoReporte } from "./repositorio.js";

const USUARIO: Usuario = { id: "5b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e", anonimo: true };
const PLAZA = "11111111-0000-0000-0000-000000000001";
const REPORTE: ReportePublico = {
  id: "22222222-0000-0000-0000-000000000001",
  estacionamiento_id: PLAZA,
  estado: "ocupado",
  creado_en: "2026-12-19T12:00:00+00:00",
  expira_en: "2026-12-19T12:45:00+00:00",
};
const CUERPO = { estacionamiento_id: PLAZA, estado: "ocupado", idempotency_key: "clave-0001" };

function app(
  resultado: ResultadoReporte | Error = { tipo: "creado", reporte: REPORTE },
  limite?: Limitador,
) {
  const crear = vi.fn<RepositorioReportes["crear"]>(async () => {
    if (resultado instanceof Error) throw resultado;
    return resultado;
  });
  const a = crearApp(
    depsDePrueba({
      reportes: { crear },
      verificarToken: async (t) => (t === "token-valido" ? USUARIO : null),
      ...(limite ? { limiteReportes: limite } : {}),
    }),
  );
  return { a, crear };
}

function post(
  a: ReturnType<typeof app>["a"],
  cuerpo: unknown = CUERPO,
  token: string | null = "token-valido",
) {
  return a.request("/api/reportes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
}

const codigo = async (res: Response) =>
  ((await res.json()) as { error: { codigo: string } }).error.codigo;

afterEach(() => vi.restoreAllMocks());

describe("POST /api/reportes", () => {
  it("201 y crea el reporte con el usuario del token", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { a, crear } = app();
    const res = await post(a);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(REPORTE);
    expect(crear).toHaveBeenCalledWith(USUARIO.id, CUERPO);
    const linea = String(log.mock.calls[0]?.[0]);
    expect(linea).toContain("reporte_creado");
    expect(linea).not.toContain(USUARIO.id);
  });

  it("ignora un usuario_id enviado en el cuerpo", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { a, crear } = app();
    await post(a, { ...CUERPO, usuario_id: "00000000-0000-0000-0000-0000000000ff" });
    expect(crear).toHaveBeenCalledWith(USUARIO.id, CUERPO);
  });

  it("200 con el mismo reporte si es un reintento", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const res = await post(app({ tipo: "repetido", reporte: REPORTE }).a);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(REPORTE);
  });

  it.each([
    ["sin token", null],
    ["token inválido", "otro-token"],
  ])("401 %s, sin tocar la base", async (_caso, token) => {
    const { a, crear } = app();
    const res = await post(a, CUERPO, token);
    expect(res.status).toBe(401);
    expect(await codigo(res)).toBe("no_autenticado");
    expect(crear).not.toHaveBeenCalled();
  });

  it.each([
    ["estado inválido", { ...CUERPO, estado: "reservado" }],
    ["sin idempotency_key", { estacionamiento_id: PLAZA, estado: "libre" }],
    ["clave corta", { ...CUERPO, idempotency_key: "abc" }],
    ["id no UUID", { ...CUERPO, estacionamiento_id: "123" }],
    ["JSON roto", "{no json"],
  ])("400 %s", async (_caso, cuerpo) => {
    const res = await post(app().a, cuerpo);
    expect(res.status).toBe(400);
    expect(await codigo(res)).toBe("parametros_invalidos");
  });

  it("404 si la plaza no existe", async () => {
    const res = await post(app({ tipo: "plaza_inexistente" }).a);
    expect(res.status).toBe(404);
  });

  it("409 si la clave ya se usó para otro reporte", async () => {
    const res = await post(app({ tipo: "conflicto" }).a);
    expect(res.status).toBe(409);
    expect(await codigo(res)).toBe("conflicto");
  });

  it("429 con Retry-After al superar 10 por hora, con el usuario hasheado", async () => {
    const claves: string[] = [];
    const limite: Limitador = async (k) => {
      claves.push(k);
      return { permitido: false, restante: 0, reinicioMs: Date.now() + 600_000 };
    };
    const { a, crear } = app(undefined, limite);
    const res = await post(a);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(500);
    expect(claves[0]).toMatch(/^usuario:[0-9a-f]{16}$/);
    expect(crear).not.toHaveBeenCalled();
  });

  it("503 si la base falla, sin detalles", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await post(app(new ErrorBase("XX000", 500)).a);
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain("XX000");
  });
});
