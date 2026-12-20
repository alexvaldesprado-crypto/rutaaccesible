import { describe, expect, it, vi } from "vitest";
import { constructorDictado, dictar, textoParaVoz } from "./voz";

describe("voz", () => {
  it("detecta el dictado con o sin prefijo webkit", () => {
    const R = function Reconocedor() {};
    expect(constructorDictado({})).toBeNull();
    expect(constructorDictado({ webkitSpeechRecognition: R as never })).toBe(R);
    expect(constructorDictado(undefined)).toBeNull();
  });

  it("dicta en es-CL y entrega el texto final", () => {
    const instancias: {
      lang: string;
      onresult: ((e: unknown) => void) | null;
      start: () => void;
    }[] = [];
    class R {
      lang = "";
      interimResults = false;
      continuous = true;
      onresult: ((e: unknown) => void) | null = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        instancias.push(this);
      }
    }
    const alTexto = vi.fn();
    dictar(R as never, { alTexto, alFallo: vi.fn(), alTerminar: vi.fn() });
    const r = instancias[0];
    expect(r?.lang).toBe("es-CL");
    r?.onresult?.({ results: [Object.assign([{ transcript: " hola " }], { isFinal: true })] });
    expect(alTexto).toHaveBeenCalledWith("hola", true);
  });

  it("limpia el Markdown antes de leer en voz alta", () => {
    expect(textoParaVoz("**Av. Andrés Bello**, a 80 m.\n\n1. [Ley](https://x.cl)")).toBe(
      "Av. Andrés Bello, a 80 m. 1. Ley",
    );
  });
});
