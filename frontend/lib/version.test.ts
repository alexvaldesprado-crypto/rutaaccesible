import { describe, expect, it, vi } from "vitest";
import { versionPublicada } from "./version";

const resp = (status: number, cuerpo: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(cuerpo), { status }));

describe("versionPublicada", () => {
  it("lee /version sin caché", async () => {
    const f = resp(200, { version: "def5678" });
    expect(await versionPublicada(f)).toBe("def5678");
    expect(f.mock.calls[0]?.[0]).toBe("/version");
    expect(f.mock.calls[0]?.[1]?.cache).toBe("no-store");
  });

  it("null si falla la red, el servidor o el formato", async () => {
    expect(
      await versionPublicada(vi.fn<typeof fetch>(async () => Promise.reject(new Error("x")))),
    ).toBeNull();
    expect(await versionPublicada(resp(503, {}))).toBeNull();
    expect(await versionPublicada(resp(200, { otra: 1 }))).toBeNull();
  });
});
