import { describe, expect, it, vi } from "vitest";
import { cargarDetalle, enlacesNavegacion, enviarReporte } from "./detalle";

const resp = (status: number, cuerpo: unknown = {}) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(cuerpo), { status }));
const ID = "11111111-0000-0000-0000-000000000001";
/** Valor sintético de baja entropía (no es un secreto). */
const CLAVE_PRUEBA = "prueba-prueba";

describe("cargarDetalle", () => {
  it.each([
    ["no_encontrado", resp(404)],
    ["no_encontrado", resp(400)],
    ["servidor", resp(503)],
    ["servidor", resp(200, { raro: 1 })],
    ["sin_red", vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("offline")))],
  ])("%s", async (fallo, f) => {
    expect(await cargarDetalle(ID, f)).toEqual({ ok: false, fallo });
  });
});

describe("enviarReporte", () => {
  const pedido = {
    estacionamientoId: ID,
    estado: "libre" as const,
    idempotencyKey: CLAVE_PRUEBA,
    token: "jwt",
  };

  it("envía el JWT y la clave de idempotencia", async () => {
    const f = resp(201);
    expect(await enviarReporte(pedido, f)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] ?? [];
    expect(url).toBe("/api/reportes");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer jwt");
    expect(JSON.parse(String(init?.body))).toEqual({
      estacionamiento_id: ID,
      estado: "libre",
      idempotency_key: CLAVE_PRUEBA,
    });
  });

  it.each([
    [401, "no_autenticado"],
    [404, "no_encontrado"],
    [409, "conflicto"],
    [429, "demasiadas_solicitudes"],
    [503, "servidor"],
  ])("HTTP %i → %s", async (status, fallo) => {
    expect(await enviarReporte(pedido, resp(status))).toEqual({ ok: false, fallo });
  });
});

describe("enlacesNavegacion", () => {
  it("arma los deep links con las coordenadas de la plaza", () => {
    const e = enlacesNavegacion(-33.4176, -70.6062);
    expect(e.googleMaps).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=-33.4176,-70.6062&travelmode=driving",
    );
    expect(e.waze).toBe("https://waze.com/ul?ll=-33.4176,-70.6062&navigate=yes");
  });
});
