import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchConReintentos } from "./http.js";

afterEach(() => vi.unstubAllGlobals());

function secuencia(...respuestas: (number | Error)[]) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => {
    const r = respuestas.shift();
    if (r instanceof Error) throw r;
    return new Response("{}", { status: r ?? 200 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const sinEspera = { esperar: async () => undefined, azar: () => 0 };

describe("fetchConReintentos", () => {
  it("reintenta 429 y 5xx hasta tener éxito", async () => {
    const fn = secuencia(429, 503, 200);
    const res = await fetchConReintentos("https://x.test", {}, sinEspera);
    expect(res.status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("no reintenta errores 4xx distintos de 429", async () => {
    const fn = secuencia(400);
    expect((await fetchConReintentos("https://x.test", {}, sinEspera)).status).toBe(400);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reintenta errores de red y lanza el último si se agotan", async () => {
    const fn = secuencia(new TypeError("red"), new TypeError("red"));
    await expect(
      fetchConReintentos("https://x.test", {}, { ...sinEspera, intentos: 2 }),
    ).rejects.toThrow("red");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("espera con backoff exponencial más jitter", async () => {
    secuencia(500, 500, 200);
    const esperas: number[] = [];
    await fetchConReintentos(
      "https://x.test",
      {},
      { baseMs: 100, azar: () => 0.5, esperar: async (ms) => void esperas.push(ms) },
    );
    expect(esperas).toEqual([150, 250]);
  });
});
