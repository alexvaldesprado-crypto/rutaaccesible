import { describe, expect, it } from "vitest";
import { avisoLocal } from "./avisos";

function almacen() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

describe("avisoLocal", () => {
  it("se recuerda en el teléfono por clave", () => {
    const a = almacen();
    expect(avisoLocal("ubicacion", a).visto()).toBe(false);
    avisoLocal("ubicacion", a).marcar();
    expect(avisoLocal("ubicacion", a).visto()).toBe(true);
    expect(avisoLocal("voz", a).visto()).toBe(false);
    expect([...a.m.keys()]).toEqual(["rutaaccesible:aviso-ubicacion"]);
  });

  it("sin almacenamiento (o si falla) recuerda durante la visita y no lanza", () => {
    const sin = avisoLocal("voz", undefined);
    sin.marcar();
    expect(sin.visto()).toBe(true);
    const roto = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    const a = avisoLocal("voz", roto);
    expect(a.visto()).toBe(false);
    a.marcar();
    expect(a.visto()).toBe(true);
  });
});
