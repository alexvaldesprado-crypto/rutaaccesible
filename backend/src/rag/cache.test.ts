import { describe, expect, it } from "vitest";
import { cacheUpstash, claveCache, normalizarPregunta, sinCache } from "./cache.js";

describe("caché de embeddings", () => {
  it("normaliza mayúsculas y espacios", () => {
    expect(normalizarPregunta("  ¿Qué   es la\nCredencial?  ")).toBe("¿qué es la credencial?");
    expect(claveCache("¿Multa?")).toBe(claveCache("  ¿multa? "));
  });

  it("la clave no contiene la pregunta en claro", () => {
    const clave = claveCache("mi rut es 11.111.111-1");
    expect(clave).toMatch(/^rag:emb:voyage-4:[0-9a-f]{64}$/);
    expect(clave).not.toContain("111");
  });

  it("sin Upstash configurado no hay caché", async () => {
    const cache = cacheUpstash(() => undefined);
    expect(cache).toBe(sinCache);
    expect(await cache.leer("x")).toBeNull();
  });
});
