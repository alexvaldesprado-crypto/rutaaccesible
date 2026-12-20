import { describe, expect, it, vi } from "vitest";
import {
  decidirPropuesta,
  enviarMensaje,
  idSesionChat,
  parserSse,
  textoTool,
  type EventoChat,
} from "./chat";

const sse = (eventos: [string, object][]) =>
  eventos.map(([t, d]) => `event: ${t}\ndata: ${JSON.stringify(d)}\n\n`).join("");

function respuestaSse(cuerpo: string, trozos = 3) {
  const paso = Math.ceil(cuerpo.length / trozos);
  const partes = Array.from({ length: trozos }, (_, i) => cuerpo.slice(i * paso, (i + 1) * paso));
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of partes) c.enqueue(new TextEncoder().encode(p));
      c.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

describe("parserSse", () => {
  it("arma eventos aunque lleguen cortados en cualquier punto", () => {
    const eventos: EventoChat[] = [];
    const leer = parserSse((e) => eventos.push(e));
    const texto = sse([
      ["token", { texto: "Hola" }],
      ["fin", { intencion: "charla", iteraciones: 0, citas: [] }],
    ]);
    for (const c of texto) leer(c);
    expect(eventos).toEqual([
      { tipo: "token", texto: "Hola" },
      { tipo: "fin", intencion: "charla", iteraciones: 0, citas: [] },
    ]);
  });

  it("ignora eventos desconocidos o corruptos sin cortar el resto", () => {
    const eventos: EventoChat[] = [];
    const leer = parserSse((e) => eventos.push(e));
    leer(
      'event: raro\ndata: {}\n\nevent: token\ndata: {roto\n\nevent: token\ndata: {"texto":"ok"}\n\n',
    );
    expect(eventos).toEqual([{ tipo: "token", texto: "ok" }]);
  });

  it("acepta fin sin citas (backend anterior)", () => {
    const eventos: EventoChat[] = [];
    parserSse((e) => eventos.push(e))('event: fin\ndata: {"intencion":null,"iteraciones":1}\n\n');
    expect(eventos[0]).toEqual({ tipo: "fin", intencion: null, iteraciones: 1, citas: [] });
  });
});

describe("enviarMensaje", () => {
  it("redondea la ubicación, manda el JWT y entrega los eventos del stream", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      respuestaSse(
        sse([
          ["token", { texto: "Hay dos." }],
          ["fin", { intencion: "estacionamiento", iteraciones: 1, citas: [] }],
        ]),
      ),
    );
    const eventos: EventoChat[] = [];
    const r = await enviarMensaje(
      {
        sesionId: "s",
        mensaje: "¿cerca?",
        ubicacion: { lat: -33.425512, lng: -70.614567 },
        token: "jwt",
      },
      (e) => eventos.push(e),
      { fetcher },
    );
    expect(r).toEqual({ ok: true });
    expect(eventos.map((e) => e.tipo)).toEqual(["token", "fin"]);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(String(init?.body))).toEqual({
      sesion_id: "s",
      mensaje: "¿cerca?",
      ubicacion: { lat: -33.426, lng: -70.615 },
    });
    expect((init?.headers as Record<string, string>)["Authorization"]).toBe("Bearer jwt");
  });

  it("traduce errores HTTP y de red", async () => {
    const con = (res: Response | Error) =>
      enviarMensaje({ sesionId: "s", mensaje: "x", token: null }, () => undefined, {
        fetcher: async () => {
          if (res instanceof Error) throw res;
          return res;
        },
      });
    expect(
      await con(new Response(null, { status: 429, headers: { "Retry-After": "30" } })),
    ).toEqual({
      ok: false,
      fallo: "demasiadas_solicitudes",
      reintentarEnS: 30,
    });
    expect(await con(new Response(null, { status: 503 }))).toEqual({
      ok: false,
      fallo: "servidor",
    });
    expect(await con(new Error("offline"))).toEqual({ ok: false, fallo: "sin_red" });
  });
});

describe("decidirPropuesta", () => {
  it("sin JWT no llama a la API", async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect(
      await decidirPropuesta(
        { sesionId: "s", token: "t", decision: "confirmar", jwt: null },
        fetcher,
      ),
    ).toEqual({
      ok: false,
      fallo: "no_autenticado",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("envía la decisión y traduce 410 y 403", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
    expect(
      await decidirPropuesta(
        { sesionId: "s", token: "t", decision: "confirmar", jwt: "j" },
        fetcher,
      ),
    ).toEqual({ ok: true });
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({
      sesion_id: "s",
      token: "t",
      decision: "confirmar",
    });
    const con = (status: number) =>
      decidirPropuesta(
        { sesionId: "s", token: "t", decision: "cancelar", jwt: "j" },
        async () => new Response(null, { status }),
      );
    expect(await con(410)).toEqual({ ok: false, fallo: "vencida" });
    expect(await con(403)).toEqual({ ok: false, fallo: "prohibido" });
  });
});

describe("idSesionChat y textoTool", () => {
  it("reutiliza el id de la pestaña y crea uno si no hay", () => {
    const datos = new Map<string, string>();
    const almacen = {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
    };
    const nuevo = vi.fn(() => "11111111-1111-4111-8111-111111111111");
    expect(idSesionChat(almacen, nuevo)).toBe("11111111-1111-4111-8111-111111111111");
    expect(idSesionChat(almacen, nuevo)).toBe("11111111-1111-4111-8111-111111111111");
    expect(nuevo).toHaveBeenCalledTimes(1);
  });

  it("describe cada tool en español", () => {
    expect(textoTool("buscar_lugares", { tipo: "bencinera" })).toBe("Busqué bencineras cerca");
    expect(textoTool("consultar_guia", {})).toBe("Consulté la guía de RutaAccesible");
    expect(textoTool("otra", {})).toBe("Usé una herramienta");
  });
});
