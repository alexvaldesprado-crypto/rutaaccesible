import { afterEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../crear-app.js";
import { ErrorBase } from "../datos/supabase.js";
import type { Limitador } from "../limite/limitador.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { DetallePlaza, PlazaCercana } from "./esquemas.js";
import type { RepositorioEstacionamientos } from "./repositorio.js";

const ID = "11111111-0000-0000-0000-000000000001";
const PLAZA: PlazaCercana = {
  id: ID,
  comuna: "providencia",
  direccion: "Calle sintética 1",
  capacidad: 2,
  fuente: "propio",
  verificado: true,
  categoria: "reservado" as const,
  cupos_totales: null,
  lat: -33.4177,
  lng: -70.6068,
  distancia_m: 36,
  estado_estimado: "libre",
  ultimo_reporte: "2026-12-19T12:00:00+00:00",
};
const DETALLE: DetallePlaza = {
  ...PLAZA,
  actualizado_en: "2026-12-18T00:00:00+00:00",
  reportes_vigentes: { libre: 1 },
  ultimos_reportes: [{ estado: "libre", creado_en: "2026-12-19T12:00:00+00:00" }],
};

function app(repo: Partial<RepositorioEstacionamientos> = {}, limitePublico?: Limitador) {
  const estacionamientos = {
    buscar: vi.fn(async () => [PLAZA]),
    detalle: vi.fn(async () => DETALLE),
    ...repo,
  };
  return {
    estacionamientos,
    app: crearApp(depsDePrueba({ estacionamientos, ...(limitePublico ? { limitePublico } : {}) })),
  };
}

const CC = "lat=-33.4175&lng=-70.6065";
const codigo = async (res: Response) =>
  ((await res.json()) as { error: { codigo: string } }).error.codigo;

afterEach(() => vi.restoreAllMocks());

describe("GET /api/estacionamientos", () => {
  it("busca con radio por defecto 500 m y devuelve la lista", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { app: a, estacionamientos } = app();
    const res = await a.request(`/api/estacionamientos?${CC}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ estacionamientos: [PLAZA], total: 1, radio_m: 500 });
    expect(estacionamientos.buscar).toHaveBeenCalledWith({
      lat: -33.4175,
      lng: -70.6065,
      radio: 500,
      publicos: "si",
    });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("pasa radio y comuna", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { app: a, estacionamientos } = app();
    await a.request(`/api/estacionamientos?${CC}&radio=3000&comuna=las_condes`);
    expect(estacionamientos.buscar).toHaveBeenCalledWith({
      lat: -33.4175,
      lng: -70.6065,
      radio: 3000,
      comuna: "las_condes",
      publicos: "si",
    });
  });

  it("publicos=no pide solo los reservados", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { app: a, estacionamientos } = app();
    await a.request(`/api/estacionamientos?${CC}&publicos=no`);
    expect(estacionamientos.buscar).toHaveBeenCalledWith(
      expect.objectContaining({ publicos: "no" }),
    );
  });

  it.each([
    ["sin lat", "lng=-70.6"],
    ["radio 3001", `${CC}&radio=3001`],
    ["radio 0", `${CC}&radio=0`],
    ["comuna fuera de alcance", `${CC}&comuna=vitacura`],
    ["lat no numérica", "lat=abc&lng=-70.6"],
  ])("400 parametros_invalidos: %s", async (_caso, query) => {
    const res = await app().app.request(`/api/estacionamientos?${query}`);
    expect(res.status).toBe(400);
    expect(await codigo(res)).toBe("parametros_invalidos");
  });

  it("400 fuera_de_alcance fuera de las 4 comunas", async () => {
    const res = await app().app.request("/api/estacionamientos?lat=-33.0472&lng=-71.6127"); // Valparaíso
    expect(res.status).toBe(400);
    expect(await codigo(res)).toBe("fuera_de_alcance");
  });

  it("503 si la base falla, sin filtrar detalles", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { app: a } = app({
      buscar: async () => {
        throw new ErrorBase("PGRST301", 500);
      },
    });
    const res = await a.request(`/api/estacionamientos?${CC}`);
    expect(res.status).toBe(503);
    const texto = await res.text();
    expect(texto).toContain("servicio_no_disponible");
    expect(texto).not.toContain("PGRST301");
  });

  it("el log redondea las coordenadas a 3 decimales", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await app().app.request("/api/estacionamientos?lat=-33.417512&lng=-70.606549");
    const linea = String(log.mock.calls[0]?.[0]);
    expect(linea).toContain('"lat":-33.418');
    expect(linea).toContain('"lng":-70.607');
    expect(linea).not.toContain("-33.417512");
  });
});

describe("GET /api/estacionamientos/:id", () => {
  it("devuelve el detalle", async () => {
    const res = await app().app.request(`/api/estacionamientos/${ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(DETALLE);
  });

  it("404 si no existe", async () => {
    const res = await app({ detalle: async () => null }).app.request(`/api/estacionamientos/${ID}`);
    expect(res.status).toBe(404);
    expect(await codigo(res)).toBe("no_encontrado");
  });

  it("400 si el id no es un UUID", async () => {
    const res = await app().app.request("/api/estacionamientos/no-es-uuid");
    expect(res.status).toBe(400);
  });
});

describe("rate limit por IP", () => {
  it("429 con Retry-After cuando se excede, y la IP llega hasheada", async () => {
    const claves: string[] = [];
    const limitador: Limitador = async (clave) => {
      claves.push(clave);
      return { permitido: false, restante: 0, reinicioMs: Date.now() + 30_000 };
    };
    const res = await app({}, limitador).app.request(`/api/estacionamientos?${CC}`, {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
    });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(25);
    expect(await codigo(res)).toBe("demasiadas_solicitudes");
    expect(claves[0]).toMatch(/^ip:[0-9a-f]{16}$/);
    expect(claves[0]).not.toContain("203.0.113.7");
  });

  it("cuenta una sola vez por petición, en la lista y en el detalle", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const limitador = vi.fn<Limitador>(async () => ({
      permitido: true,
      restante: 19,
      reinicioMs: 0,
    }));
    const { app: a } = app({}, limitador);
    await a.request(`/api/estacionamientos?${CC}`);
    expect(limitador).toHaveBeenCalledTimes(1);
    await a.request(`/api/estacionamientos/${ID}`);
    expect(limitador).toHaveBeenCalledTimes(2);
  });

  it("también limita el detalle, pero no /api/health", async () => {
    const limitador = vi.fn<Limitador>(async () => ({
      permitido: false,
      restante: 0,
      reinicioMs: 0,
    }));
    const { app: a } = app({}, limitador);
    expect((await a.request(`/api/estacionamientos/${ID}`)).status).toBe(429);
    expect((await a.request("/api/health")).status).toBe(200);
    expect(limitador).toHaveBeenCalledTimes(1);
  });
});
