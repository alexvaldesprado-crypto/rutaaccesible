import { afterEach, describe, expect, it, vi } from "vitest";
import { aVectorPg, embeberConVoyage, ErrorEmbeddings, lotes } from "./voyage.js";

afterEach(() => vi.unstubAllGlobals());

const CLAVE = "voyage-prueba";
const leer = (n: string) => (n === "VOYAGE_API_KEY" ? CLAVE : undefined);
const sinEspera = { intentos: 2, baseMs: 0, timeoutMs: 1_000, esperar: async () => undefined };
const vector = (x: number) => Array.from({ length: 1_024 }, () => x);

function responder(...respuestas: (Response | ((cuerpo: { input: string[] }) => Response))[]) {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    const r = respuestas.shift() ?? new Response("{}", { status: 500 });
    return typeof r === "function" ? r(JSON.parse(String(init?.body))) : r;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ok = (c: { input: string[] }) =>
  Response.json({
    data: c.input.map((_, i) => ({ index: i, embedding: vector(i) })).reverse(),
    usage: { total_tokens: 10 * c.input.length },
  });

describe("embeberConVoyage", () => {
  it("pide voyage-4 con 1.024 dimensiones y el input_type indicado, y ordena por índice", async () => {
    const fn = responder(ok);
    const r = await embeberConVoyage(leer, sinEspera)(["a", "b"], "query");
    const [url, init] = fn.mock.calls[0] ?? [];
    expect(url).toBe("https://api.voyageai.com/v1/embeddings");
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "voyage-4",
      input: ["a", "b"],
      input_type: "query",
      output_dimension: 1_024,
    });
    expect(r.vectores.map((v) => v[0])).toEqual([0, 1]);
    expect(r.tokens).toBe(20);
  });

  it("envía en lotes de 64", async () => {
    const fn = responder(ok, ok);
    const r = await embeberConVoyage(leer, sinEspera)(
      Array.from({ length: 70 }, (_, i) => `t${i}`),
      "document",
    );
    expect(fn).toHaveBeenCalledTimes(2);
    expect(r.vectores).toHaveLength(70);
  });

  it("reintenta un 429 y luego responde", async () => {
    const fn = responder(new Response("{}", { status: 429 }), ok);
    await embeberConVoyage(leer, sinEspera)(["a"], "query");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("falla tipado sin filtrar la clave: sin configurar, error HTTP o dimensión incorrecta", async () => {
    await expect(embeberConVoyage(() => undefined)(["a"], "query")).rejects.toMatchObject({
      codigo: "no_configurado",
    });
    responder(new Response("{}", { status: 401 }));
    const e = await embeberConVoyage(leer, sinEspera)(["a"], "query").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorEmbeddings);
    expect(String((e as Error).message)).not.toContain(CLAVE);
    responder(() =>
      Response.json({ data: [{ index: 0, embedding: [1, 2] }], usage: { total_tokens: 1 } }),
    );
    await expect(embeberConVoyage(leer, sinEspera)(["a"], "query")).rejects.toMatchObject({
      codigo: "invalido",
    });
  });
});

describe("lotes", () => {
  it("corta por tokens estimados y por cantidad de textos", () => {
    const t = "x".repeat(3_000); // ~1.000 tokens
    expect(lotes(Array.from({ length: 20 }, () => t)).map((l) => l.length)).toEqual([8, 8, 4]);
    expect(lotes(Array.from({ length: 70 }, () => "a")).map((l) => l.length)).toEqual([64, 6]);
    expect(lotes(["x".repeat(60_000), "a"]).map((l) => l.length)).toEqual([1, 1]);
  });
});

describe("aVectorPg", () => {
  it("serializa en el formato de pgvector", () => {
    expect(aVectorPg([0.5, -1, 2])).toBe("[0.5,-1,2]");
  });
});
