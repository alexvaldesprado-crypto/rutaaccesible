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

  it("escucha en continuo y corta tras 4 s de silencio, no en la primera pausa", () => {
    vi.useFakeTimers();
    try {
      const instancias: {
        continuous: boolean;
        onresult: ((e: unknown) => void) | null;
        onend: (() => void) | null;
        stop: ReturnType<typeof vi.fn>;
      }[] = [];
      class R {
        lang = "";
        interimResults = false;
        continuous = false;
        onresult: ((e: unknown) => void) | null = null;
        onerror = null;
        onend: (() => void) | null = null;
        start = vi.fn();
        stop = vi.fn(() => this.onend?.());
        constructor() {
          instancias.push(this);
        }
      }
      const alTerminar = vi.fn();
      dictar(R as never, { alTexto: vi.fn(), alFallo: vi.fn(), alTerminar });
      const r = instancias[0];
      expect(r?.continuous).toBe(true);
      const frase = (t: string) =>
        r?.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: true })] });
      vi.advanceTimersByTime(5_000); // pensando antes de hablar: aún escucha
      frase("estacionamientos");
      vi.advanceTimersByTime(3_000); // pausa de 3 s a mitad de frase: aún escucha
      expect(r?.stop).not.toHaveBeenCalled();
      frase("estacionamientos en Ñuñoa");
      vi.advanceTimersByTime(4_000);
      expect(r?.stop).toHaveBeenCalledTimes(1);
      expect(alTerminar).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sin hablar, corta a los 8 s", () => {
    vi.useFakeTimers();
    try {
      const stop = vi.fn();
      class R {
        lang = "";
        interimResults = false;
        continuous = false;
        onresult = null;
        onerror = null;
        onend = null;
        start = vi.fn();
        stop = stop;
      }
      dictar(R as never, { alTexto: vi.fn(), alFallo: vi.fn(), alTerminar: vi.fn() });
      vi.advanceTimersByTime(7_999);
      expect(stop).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("con el reloj del navegador no lanza «Illegal invocation» (setTimeout fuera de window)", () => {
    // Como en Chrome: setTimeout y clearTimeout fallan si se llaman como método de otro objeto.
    const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
    const estricto = <F extends (...a: never[]) => unknown>(f: F) =>
      function (this: unknown, ...a: Parameters<F>) {
        if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
        return f(...a);
      };
    vi.stubGlobal("setTimeout", estricto(real.set as never));
    vi.stubGlobal("clearTimeout", estricto(real.clear as never));
    try {
      const start = vi.fn();
      class R {
        lang = "";
        interimResults = false;
        continuous = false;
        onresult = null;
        onerror = null;
        onend: (() => void) | null = null;
        start = start;
        stop() {
          this.onend?.();
        }
      }
      const detener = dictar(R as never, {
        alTexto: vi.fn(),
        alFallo: vi.fn(),
        alTerminar: vi.fn(),
      });
      expect(start).toHaveBeenCalledOnce();
      expect(() => detener()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("limpia el Markdown antes de leer en voz alta", () => {
    expect(textoParaVoz("**Av. Andrés Bello**, a 80 m.\n\n1. [Ley](https://x.cl)")).toBe(
      "Av. Andrés Bello, a 80 m. 1. Ley",
    );
  });
});
