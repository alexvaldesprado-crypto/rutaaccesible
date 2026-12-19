import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBase, rpcSupabase } from "./supabase.js";

const entorno: Record<string, string> = {
  SUPABASE_URL: "https://db.ejemplo.test/",
  SUPABASE_SERVICE_ROLE_KEY: "clave-ficticia",
};

afterEach(() => vi.unstubAllGlobals());

describe("rpcSupabase", () => {
  it("hace POST a /rest/v1/rpc/<nombre> con la clave en apikey", async () => {
    const fetch = vi.fn(async (_u: string, _i?: RequestInit) => new Response("[]"));
    vi.stubGlobal("fetch", fetch);
    expect(await rpcSupabase((n) => entorno[n])("buscar", { a: 1 })).toEqual([]);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("https://db.ejemplo.test/rest/v1/rpc/buscar");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["apikey"]).toBe("clave-ficticia");
  });

  it("convierte errores de PostgREST en ErrorBase con el código SQLSTATE", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response(JSON.stringify({ code: "22023" }), { status: 400 }),
    );
    await expect(rpcSupabase((n) => entorno[n])("buscar", {})).rejects.toMatchObject({
      codigo: "22023",
      estadoHttp: 400,
    });
  });

  it("sin configuración lanza no_configurado", async () => {
    await expect(rpcSupabase(() => undefined)("buscar", {})).rejects.toBeInstanceOf(ErrorBase);
  });
});
