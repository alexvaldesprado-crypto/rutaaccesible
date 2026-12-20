import { describe, expect, it } from "vitest";
import { claveMemoria, MAX_MENSAJES, memoriaEnMemoria, memoriaUpstash } from "./memoria.js";

describe("memoria de sesión", () => {
  it("guarda y devuelve como máximo los últimos 20 mensajes", async () => {
    const m = memoriaEnMemoria();
    for (let i = 0; i < 15; i++) {
      await m.guardar("s", [
        { rol: "user", texto: `p${i}` },
        { rol: "assistant", texto: `r${i}` },
      ]);
    }
    const h = await m.cargar("s");
    expect(h).toHaveLength(MAX_MENSAJES);
    expect(h.at(-1)).toEqual({ rol: "assistant", texto: "r14" });
    expect(await m.cargar("otra")).toEqual([]);
  });

  it("la clave sigue spec.md §7 y sin Redis no falla", async () => {
    expect(claveMemoria("abc")).toBe("sesion:abc:mensajes");
    const m = memoriaUpstash(() => undefined);
    await m.guardar("s", [{ rol: "user", texto: "x" }]);
    expect(await m.cargar("s")).toEqual([{ rol: "user", texto: "x" }]);
  });
});
