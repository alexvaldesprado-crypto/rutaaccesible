import { describe, expect, it } from "vitest";
import { crearApp } from "../crear-app.js";
import { ErrorBase } from "../datos/supabase.js";
import { depsDePrueba } from "../pruebas/dependencias.js";

const RED = [
  { nombre: "Baquedano", lineas: ["L1" as const, "L5" as const], lat: -33.4372, lng: -70.6345 },
  { nombre: "Los Leones", lineas: ["L1" as const, "L6" as const], lat: -33.4224, lng: -70.6088 },
];

describe("GET /api/metro", () => {
  it("devuelve la red completa con caché larga", async () => {
    const app = crearApp(
      depsDePrueba({ metro: { listar: async () => RED, cercanas: async () => [] } }),
    );
    const res = await app.request("/api/metro");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=86400");
    expect(await res.json()).toEqual({ estaciones: RED, total: 2, fuente: "openstreetmap" });
  });

  it("si la base falla: 503 sin detalles internos", async () => {
    const app = crearApp(
      depsDePrueba({
        metro: {
          listar: async () => {
            throw new ErrorBase("PGRST500", 500);
          },
          cercanas: async () => [],
        },
      }),
    );
    const res = await app.request("/api/metro");
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("PGRST500");
  });
});
