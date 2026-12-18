import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDb, checkLlm, checkRedis } from "./checks.js";

// Valores ficticios solo para el test: no son credenciales.
const entorno: Record<string, string> = {
  SUPABASE_URL: "https://db.ejemplo.test/",
  SUPABASE_SERVICE_ROLE_KEY: "clave-ficticia",
  UPSTASH_REDIS_REST_URL: "https://redis.ejemplo.test",
  UPSTASH_REDIS_REST_TOKEN: "token-ficticio",
  ANTHROPIC_API_KEY: "clave-ficticia",
};
const leer = (n: string) => entorno[n];
const vacio = () => undefined;

function mockFetch(res: Response | Error) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (res instanceof Error) throw res;
    return res;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("checks de salud", () => {
  it("sin variables de entorno quedan como no_configurado y no llaman a la red", async () => {
    const fetch = mockFetch(new Response("{}"));
    expect(await checkDb(vacio)()).toBe("no_configurado");
    expect(await checkRedis(vacio)()).toBe("no_configurado");
    expect(await checkLlm(vacio)()).toBe("no_configurado");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("db ok con 200 y llama a PostgREST sin doble barra", async () => {
    const fetch = mockFetch(new Response("{}", { status: 200 }));
    expect(await checkDb(leer)()).toBe("ok");
    expect(fetch.mock.calls[0]?.[0]).toBe("https://db.ejemplo.test/rest/v1/");
  });

  it("redis ok solo si responde PONG", async () => {
    mockFetch(new Response(JSON.stringify({ result: "PONG" })));
    expect(await checkRedis(leer)()).toBe("ok");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mockFetch(new Response(JSON.stringify({ result: "otra cosa" })));
    expect(await checkRedis(leer)()).toBe("error");
  });

  it("http 401 o timeout se reportan como error y el log no incluye secretos", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mockFetch(new Response("", { status: 401 }));
    expect(await checkLlm(leer)()).toBe("error");
    mockFetch(new DOMException("tiempo agotado", "TimeoutError"));
    expect(await checkDb(leer)()).toBe("error");
    const logs = warn.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logs).toContain("http_401");
    expect(logs).toContain("TimeoutError");
    expect(logs).not.toContain("clave-ficticia");
    expect(logs).not.toContain("ejemplo.test");
  });
});
