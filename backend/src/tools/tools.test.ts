import { describe, expect, it, vi } from "vitest";
import { propuestasEnMemoria } from "../agente/propuestas.js";
import type { DetallePlaza, PlazaCercana } from "../estacionamientos/esquemas.js";
import type { Fragmento } from "../rag/buscar.js";
import { definicionesClaude, ejecutarTool, TOOLS } from "./index.js";
import { puntoDesdeTexto } from "./consultar-trafico.js";
import type { ContextoTool, DepsTools } from "./tipos.js";

const ID = "00000000-0000-4000-8000-0000000000aa";
const USUARIO = "00000000-0000-4000-8000-0000000000bb";
const PROVIDENCIA = { lat: -33.4255, lng: -70.6145 };

const plaza: PlazaCercana = {
  id: ID,
  comuna: "providencia",
  direccion: "Av. Providencia 2000",
  capacidad: 2,
  fuente: "osm",
  verificado: null,
  categoria: "reservado" as const,
  cupos_totales: null,
  lat: -33.42,
  lng: -70.61,
  distancia_m: 120,
  estado_estimado: "libre",
  ultimo_reporte: null,
};
const detalle: DetallePlaza = {
  ...plaza,
  actualizado_en: null,
  reportes_vigentes: {},
  ultimos_reportes: [],
};
const fragmento: Fragmento = {
  fragmento_id: "00000000-0000-4000-8000-000000000001",
  slug: "normativa-multas-transito",
  titulo: "Multas",
  fuente_url: "https://ejemplo.test/multas",
  seccion: "Monto",
  contenido: "Multas\n## Monto\n\n1 a 1,5 UTM.",
  puntaje: 0.03,
  rango_semantico: 1,
  rango_lexico: 1,
};

function contexto(cambios: Partial<DepsTools> = {}, usuarioId: string | null = USUARIO) {
  const propuestas = propuestasEnMemoria();
  const deps: DepsTools = {
    estacionamientos: {
      buscar: vi.fn(async () => Array.from({ length: 12 }, () => plaza)),
      detalle: vi.fn(async (id: string) => (id === ID ? detalle : null)),
    },
    lugares: vi.fn(async () => [
      {
        nombre: "Parque A",
        tipo: "parque" as const,
        comuna: "providencia" as const,
        distancia_m: 100,
        lat: -33.42,
        lng: -70.61,
      },
      {
        nombre: "Parque B",
        tipo: "parque" as const,
        comuna: "providencia" as const,
        distancia_m: 300,
        lat: -33.43,
        lng: -70.62,
      },
    ]),
    metro: {
      cercanas: vi.fn(async () => [
        {
          nombre: "Los Leones",
          lineas: ["L1" as const, "L6" as const],
          distancia_m: 200,
          lat: -33.4224,
          lng: -70.6088,
        },
        // Fuera del alcance (Colina, ficticia): no debe llegar al agente.
        {
          nombre: "Estación ficticia en Colina",
          lineas: ["L1" as const],
          distancia_m: 2900,
          lat: -33.2017,
          lng: -70.6714,
        },
      ]),
    },
    ruta: vi.fn(async () => ({ duracion_min: 12, distancia_km: 4.5, fuente: "osrm" as const })),
    guia: vi.fn(async () => ({ fragmentos: [fragmento], modo: "hibrido" as const, cache: false })),
    propuestas,
    ...cambios,
  };
  const ctx: ContextoTool = { sesionId: "sesion-1", usuarioId, deps };
  return { ctx, deps, propuestas };
}
const callar = () => undefined;

describe("buscar_metro", () => {
  it("devuelve las estaciones cercanas con sus líneas, solo dentro del alcance", async () => {
    const { ctx, deps } = contexto();
    const r = await ejecutarTool("buscar_metro", { lat: -33.42, lng: -70.61 }, ctx, callar);
    expect(r).toEqual({
      ok: true,
      datos: {
        estaciones: [
          {
            nombre: "Los Leones",
            lineas: ["L1", "L6"],
            distancia_m: 200,
            lat: -33.4224,
            lng: -70.6088,
          },
        ],
        fuente: "openstreetmap",
      },
    });
    expect(deps.metro.cercanas).toHaveBeenCalledWith({ lat: -33.42, lng: -70.61, radio_m: 1_500 });
  });

  it("fuera del alcance (Colina) no busca", async () => {
    const { ctx, deps } = contexto();
    const r = await ejecutarTool("buscar_metro", { lat: -33.2017, lng: -70.6714 }, ctx, callar);
    expect(r).toMatchObject({ ok: false, error: { codigo: "fuera_de_alcance" } });
    expect(deps.metro.cercanas).not.toHaveBeenCalled();
  });
});

describe("registro de tools", () => {
  it("expone las 6 tools de spec.md §7 con el contrato del proyecto", () => {
    expect(TOOLS.map((t) => t.nombre)).toEqual([
      "buscar_estacionamientos",
      "buscar_lugares",
      "buscar_metro",
      "consultar_trafico",
      "consultar_guia",
      "reportar_estado",
    ]);
    for (const d of definicionesClaude()) {
      expect(d.input_schema.type).toBe("object");
      expect(d.description.length).toBeGreaterThan(40);
    }
  });

  it("rechaza tools desconocidas y entradas inválidas sin ejecutar nada", async () => {
    const { ctx, deps } = contexto();
    expect(await ejecutarTool("borrar_todo", {}, ctx, callar)).toMatchObject({
      ok: false,
      error: { codigo: "tool_desconocida" },
    });
    const r = await ejecutarTool(
      "buscar_estacionamientos",
      { lat: "x", radio_m: 9_000 },
      ctx,
      callar,
    );
    expect(r).toMatchObject({ ok: false, error: { codigo: "parametros_invalidos" } });
    expect(r.ok ? "" : r.error.mensaje).toContain("radio_m");
    expect(deps.estacionamientos.buscar).not.toHaveBeenCalled();
  });

  it("un error interno se convierte en servicio_no_disponible y el log no lleva parámetros", async () => {
    const registrar = vi.fn();
    const { ctx } = contexto({
      estacionamientos: {
        buscar: async () => {
          throw new Error("Supabase 500 con datos internos");
        },
        detalle: async () => null,
      },
    });
    const r = await ejecutarTool("buscar_estacionamientos", PROVIDENCIA, ctx, registrar);
    expect(r).toMatchObject({ ok: false, error: { codigo: "servicio_no_disponible" } });
    expect(JSON.stringify(r)).not.toContain("internos");
    const log = JSON.stringify(registrar.mock.calls[0]?.[0]);
    expect(log).toContain('"nombre":"buscar_estacionamientos"');
    expect(log).not.toContain("-33.4255");
  });
});

describe("buscar_estacionamientos", () => {
  it("usa 500 m por defecto y entrega como máximo 8", async () => {
    const { ctx, deps } = contexto();
    const r = await ejecutarTool("buscar_estacionamientos", PROVIDENCIA, ctx, callar);
    expect(r).toMatchObject({ ok: true, datos: { total: 12, radio_m: 500 } });
    expect(r.ok && (r.datos as { estacionamientos: unknown[] }).estacionamientos).toHaveLength(8);
    expect(deps.estacionamientos.buscar).toHaveBeenCalledWith({ ...PROVIDENCIA, radio: 500 });
  });

  it("separa reservados y de uso público, con los cupos que exige la norma", async () => {
    const { ctx, deps } = contexto();
    const publico = {
      ...plaza,
      id: "00000000-0000-4000-8000-0000000000cc",
      categoria: "publico" as const,
      capacidad: 5,
      cupos_totales: 450,
      distancia_m: 50,
    };
    vi.mocked(deps.estacionamientos.buscar).mockResolvedValueOnce([publico, plaza]);
    const r = await ejecutarTool("buscar_estacionamientos", PROVIDENCIA, ctx, callar);
    expect(r).toMatchObject({
      ok: true,
      datos: {
        total: 1,
        total_publicos: 1,
        estacionamientos: [{ id: ID, cupos_reservados: 2 }],
        publicos: [{ cupos_exigidos_por_norma: 5, cupos_totales: 450 }],
      },
    });
  });

  it("fuera del alcance (Colina) no consulta la base", async () => {
    const { ctx, deps } = contexto();
    const colina = { lat: -33.2017, lng: -70.6714 };
    expect(await ejecutarTool("buscar_estacionamientos", colina, ctx, callar)).toMatchObject({
      ok: false,
      error: { codigo: "fuera_de_alcance" },
    });
    expect(deps.estacionamientos.buscar).not.toHaveBeenCalled();
  });
});

describe("buscar_lugares", () => {
  it("devuelve todos los lugares cercanos, sin filtro de accesibilidad", async () => {
    const { ctx, deps } = contexto();
    const r = await ejecutarTool("buscar_lugares", { tipo: "parque", ...PROVIDENCIA }, ctx, callar);
    expect(r).toMatchObject({ ok: true, datos: { total: 2, fuente: "openstreetmap" } });
    expect(deps.lugares).toHaveBeenCalledWith({ tipo: "parque", ...PROVIDENCIA, radio_m: 1_500 });
    expect(JSON.stringify(r)).not.toContain("accesib");
  });

  it("rechaza tipos fuera de la lista", async () => {
    const { ctx } = contexto();
    expect(
      await ejecutarTool("buscar_lugares", { tipo: "casino", ...PROVIDENCIA }, ctx, callar),
    ).toMatchObject({
      ok: false,
      error: { codigo: "parametros_invalidos" },
    });
  });
});

describe("consultar_trafico", () => {
  const araucano = { lat: -33.4036, lng: -70.5737 };

  it("devuelve tiempo sin tráfico, resumen honesto y enlace a Waze", async () => {
    const { ctx } = contexto();
    const r = await ejecutarTool(
      "consultar_trafico",
      { origen: PROVIDENCIA, destino: araucano },
      ctx,
      callar,
    );
    expect(r).toMatchObject({
      ok: true,
      datos: {
        duracion_min: null,
        duracion_sin_trafico_min: 12,
        fuente: "osrm",
        enlace_waze: "https://waze.com/ul?ll=-33.4036,-70.5737&navigate=yes",
      },
    });
    expect(r.ok && (r.datos as { resumen: string }).resumen).toContain("sin tráfico");
  });

  it("acepta origen en otra comuna de la RM (Buin), pero no un destino fuera del alcance", async () => {
    const { ctx } = contexto();
    const buin = { lat: -33.7322, lng: -70.7429 };
    expect(
      (await ejecutarTool("consultar_trafico", { origen: buin, destino: araucano }, ctx, callar))
        .ok,
    ).toBe(true);
    expect(
      await ejecutarTool("consultar_trafico", { origen: araucano, destino: buin }, ctx, callar),
    ).toMatchObject({
      ok: false,
      error: { codigo: "fuera_de_alcance" },
    });
  });

  it("con texto pide coordenadas (no hay geocodificador)", async () => {
    const { ctx, deps } = contexto();
    expect(
      await ejecutarTool(
        "consultar_trafico",
        { origen: "mi casa", destino: araucano },
        ctx,
        callar,
      ),
    ).toMatchObject({ ok: false, error: { codigo: "requiere_coordenadas" } });
    expect(deps.ruta).not.toHaveBeenCalled();
  });

  it("acepta coordenadas enviadas como texto (JSON o 'lat,lng')", async () => {
    const { ctx, deps } = contexto();
    const r = await ejecutarTool(
      "consultar_trafico",
      { origen: '{"lat": -33.442, "lng": -70.645}', destino: `${araucano.lat}, ${araucano.lng}` },
      ctx,
      callar,
    );
    expect(r.ok).toBe(true);
    expect(deps.ruta).toHaveBeenCalledWith({ lat: -33.442, lng: -70.645 }, araucano);
  });

  it("el esquema para Claude sigue ofreciendo objeto o texto", () => {
    const d = definicionesClaude().find((x) => x.name === "consultar_trafico");
    expect(JSON.stringify(d?.input_schema)).toContain('"anyOf"');
  });
});

describe("puntoDesdeTexto", () => {
  it.each([
    ['{"lat":-33.4,"lng":-70.6}', { lat: -33.4, lng: -70.6 }],
    ["-33.4, -70.6", { lat: -33.4, lng: -70.6 }],
    ["Parque Bustamante", null],
    ["{no json", null],
    ["-133.4,-70.6", null],
  ])("%s", (t, esperado) => {
    expect(puntoDesdeTexto(t)).toEqual(esperado);
  });
});

describe("consultar_guia", () => {
  it("devuelve los fragmentos con slug y fuente", async () => {
    const { ctx } = contexto();
    expect(
      await ejecutarTool("consultar_guia", { pregunta: "¿multa?" }, ctx, callar),
    ).toMatchObject({
      ok: true,
      datos: {
        fragmentos: [
          { slug: "normativa-multas-transito", fuente_url: "https://ejemplo.test/multas" },
        ],
      },
    });
  });
});

describe("reportar_estado (escritura diferida, regla 4)", () => {
  it("solo crea una propuesta de un uso: no hay dependencia que escriba en la base", async () => {
    const { ctx, propuestas } = contexto();
    const r = await ejecutarTool(
      "reportar_estado",
      { estacionamiento_id: ID, estado: "ocupado" },
      ctx,
      callar,
    );
    expect(r).toMatchObject({
      ok: true,
      datos: {
        requiere_confirmacion: true,
        estacionamiento_id: ID,
        direccion: "Av. Providencia 2000",
        estado: "ocupado",
      },
    });
    const token = r.ok ? (r.datos as { token: string }).token : "";
    expect(await propuestas.consumir(token)).toEqual({
      sesion_id: "sesion-1",
      usuario_id: USUARIO,
      estacionamiento_id: ID,
      estado: "ocupado",
    });
    expect(await propuestas.consumir(token)).toBeNull(); // un solo uso
    expect(Object.keys(ctx.deps).sort()).toEqual([
      "estacionamientos",
      "guia",
      "lugares",
      "metro",
      "propuestas",
      "ruta",
    ]);
  });

  it("sin sesión no crea propuesta", async () => {
    const { ctx, propuestas } = contexto({}, null);
    expect(
      await ejecutarTool(
        "reportar_estado",
        { estacionamiento_id: ID, estado: "libre" },
        ctx,
        callar,
      ),
    ).toMatchObject({ ok: false, error: { codigo: "requiere_sesion" } });
    expect(propuestas.tamano()).toBe(0);
  });

  it("si el estacionamiento no existe no crea propuesta", async () => {
    const { ctx, propuestas } = contexto();
    expect(
      await ejecutarTool(
        "reportar_estado",
        { estacionamiento_id: "00000000-0000-4000-8000-0000000000cc", estado: "libre" },
        ctx,
        callar,
      ),
    ).toMatchObject({ ok: false, error: { codigo: "no_encontrado" } });
    expect(propuestas.tamano()).toBe(0);
  });

  it("si Redis falla no hay propuesta (fail-closed)", async () => {
    const { ctx } = contexto({
      propuestas: {
        crear: async () => {
          throw new Error("redis caído");
        },
        consumir: async () => null,
      },
    });
    expect(
      await ejecutarTool(
        "reportar_estado",
        { estacionamiento_id: ID, estado: "libre" },
        ctx,
        callar,
      ),
    ).toMatchObject({ ok: false, error: { codigo: "servicio_no_disponible" } });
  });
});
