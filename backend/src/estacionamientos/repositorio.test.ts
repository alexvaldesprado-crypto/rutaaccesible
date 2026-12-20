import { describe, expect, it, vi } from "vitest";
import { repositorioSupabase } from "./repositorio.js";

const FILA = {
  id: "11111111-0000-0000-0000-000000000001",
  plaza_comuna: "providencia",
  direccion: null,
  capacidad: 1,
  fuente: "osm",
  verificado: false,
  categoria: "publico",
  cupos_totales: 450,
  plaza_lat: -33.4,
  plaza_lng: -70.6,
  distancia_m: 120,
  estado_estimado: "sin_datos",
  ultimo_reporte: null,
};

describe("repositorioSupabase", () => {
  it("llama a la RPC con los nombres de la spec y limpia las columnas plaza_*", async () => {
    const rpc = vi.fn(async () => [FILA]);
    const [p] = await repositorioSupabase(rpc).buscar({ lat: -33.41, lng: -70.6, radio: 300 });
    expect(rpc).toHaveBeenCalledWith("buscar_estacionamientos", {
      lat: -33.41,
      lng: -70.6,
      radio_m: 300,
      comuna: null,
      solo_reservados: false,
    });
    expect(p).toMatchObject({
      comuna: "providencia",
      lat: -33.4,
      lng: -70.6,
      distancia_m: 120,
      categoria: "publico",
      cupos_totales: 450,
    });
    expect(p).not.toHaveProperty("plaza_lat");
  });

  it("rechaza respuestas con forma inesperada", async () => {
    const rpc = vi.fn(async () => [{ ...FILA, estado_estimado: "raro" }]);
    await expect(repositorioSupabase(rpc).buscar({ lat: 0, lng: 0, radio: 1 })).rejects.toThrow();
  });

  it("detalle devuelve null si la RPC devuelve null", async () => {
    const rpc = vi.fn(async () => null);
    expect(await repositorioSupabase(rpc).detalle(FILA.id)).toBeNull();
    expect(rpc).toHaveBeenCalledWith("detalle_estacionamiento", { p_id: FILA.id });
  });
});
