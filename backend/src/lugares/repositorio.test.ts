import { describe, expect, it, vi } from "vitest";
import { lugaresSupabase } from "./repositorio.js";

const fila = {
  id: "00000000-0000-4000-8000-000000000001",
  nombre: "Parque",
  lugar_tipo: "parque",
  lugar_comuna: "nunoa",
  distancia_m: 250,
  lugar_lat: -33.456789,
  lugar_lng: -70.598761,
};
const consulta = { tipo: "parque" as const, lat: -33.45, lng: -70.6, radio_m: 1500 };

describe("lugaresSupabase", () => {
  it("llama a la RPC con k = 10 y mapea las columnas", async () => {
    const rpc = vi.fn(async () => [fila]);
    const r = await lugaresSupabase(rpc)(consulta);
    expect(rpc).toHaveBeenCalledWith("buscar_lugares", { ...consulta, k: 10 });
    expect(r).toEqual([
      {
        nombre: "Parque",
        tipo: "parque",
        comuna: "nunoa",
        distancia_m: 250,
        lat: -33.45679,
        lng: -70.59876,
      },
    ]);
  });

  it("rechaza filas que no cumplen el esquema", async () => {
    await expect(lugaresSupabase(async () => [{ nombre: "x" }])(consulta)).rejects.toThrow();
  });
});
