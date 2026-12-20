import { describe, expect, it, vi } from "vitest";
import { buscarFragmentos, type Fragmento } from "./buscar.js";
import { sinCache, type CacheEmbeddings } from "./cache.js";
import { ErrorEmbeddings, type Embeber } from "./voyage.js";

const fila: Fragmento = {
  fragmento_id: "00000000-0000-4000-8000-000000000001",
  slug: "normativa-multas-transito",
  titulo: "Multas",
  fuente_url: "https://ejemplo.test/multas",
  seccion: "Monto",
  contenido: "Multas\n## Monto\n\nTexto.",
  puntaje: 0.03,
  rango_semantico: 1,
  rango_lexico: 1,
};
const vector = Array.from({ length: 1_024 }, () => 0.01);

describe("buscarFragmentos", () => {
  it("con Voyage: modo híbrido, guarda el embedding en caché y pide k=5", async () => {
    const embeber = vi.fn<Embeber>(async () => ({ vectores: [vector], tokens: 7 }));
    const rpc = vi.fn(async () => [fila]);
    const guardar = vi.fn(async () => undefined);
    const r = await buscarFragmentos("¿multa?", {
      embeber,
      rpc,
      cache: { leer: async () => null, guardar },
    });
    expect(r).toMatchObject({ modo: "hibrido", cache: false, fragmentos: [fila] });
    expect(embeber).toHaveBeenCalledWith(["¿multa?"], "query");
    expect(guardar).toHaveBeenCalledWith("¿multa?", vector);
    expect(rpc).toHaveBeenCalledWith("buscar_fragmentos", {
      query_embedding: expect.stringMatching(/^\[0\.01,/),
      query_text: "¿multa?",
      k: 5,
    });
  });

  it("con el embedding en caché no llama a Voyage", async () => {
    const embeber = vi.fn<Embeber>();
    const cache: CacheEmbeddings = { leer: async () => vector, guardar: vi.fn() };
    const r = await buscarFragmentos("¿multa?", { embeber, rpc: async () => [fila], cache });
    expect(r).toMatchObject({ modo: "hibrido", cache: true });
    expect(embeber).not.toHaveBeenCalled();
  });

  it("si Voyage falla, busca solo por texto (embedding nulo)", async () => {
    const rpc = vi.fn(async () => [{ ...fila, rango_semantico: null }]);
    const r = await buscarFragmentos("¿multa?", {
      embeber: async () => {
        throw new ErrorEmbeddings("no_disponible");
      },
      rpc,
      cache: sinCache,
    });
    expect(r.modo).toBe("solo_texto");
    expect(rpc).toHaveBeenCalledWith(
      "buscar_fragmentos",
      expect.objectContaining({ query_embedding: null }),
    );
  });

  it("rechaza filas que no cumplen el esquema", async () => {
    await expect(
      buscarFragmentos("x", {
        embeber: async () => ({ vectores: [vector], tokens: 1 }),
        rpc: async () => [{ slug: "sin-campos" }],
        cache: sinCache,
      }),
    ).rejects.toThrow();
  });
});
