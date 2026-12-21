import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenCaptcha, type Turnstile } from "./captcha";

type Opciones = Parameters<Turnstile["render"]>[1];

function falso(responder: (o: Opciones) => void): Turnstile & { remove: ReturnType<typeof vi.fn> } {
  return {
    render: (caja, o) => {
      expect(caja.isConnected).toBe(true);
      setTimeout(() => responder(o), 0);
      return "w1";
    },
    remove: vi.fn<(id: string) => void>(),
  };
}

describe("CAPTCHA (Turnstile)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("entrega el token, limpia el widget y usa el modo sin interacción en español", async () => {
    let usadas: Opciones | undefined;
    const ts = falso((o) => {
      usadas = o;
      o.callback("tok-1");
    });
    const p = tokenCaptcha("site-key", () => Promise.resolve(ts));
    await vi.runAllTimersAsync();
    expect(await p).toBe("tok-1");
    expect(usadas?.sitekey).toBe("site-key");
    expect(usadas?.appearance).toBe("interaction-only");
    expect(usadas?.language).toBe("es");
    expect(ts.remove).toHaveBeenCalledWith("w1");
    expect(document.querySelector('[aria-label="Verificación de seguridad"]')).toBeNull();
  });

  it("devuelve null si el desafío falla o vence", async () => {
    const error = tokenCaptcha("k", () => Promise.resolve(falso((o) => o["error-callback"]())));
    const vence = tokenCaptcha("k", () => Promise.resolve(falso((o) => o["expired-callback"]())));
    await vi.runAllTimersAsync();
    expect(await error).toBeNull();
    expect(await vence).toBeNull();
  });

  it("devuelve null si el script no carga o nadie responde en 60 s", async () => {
    expect(await tokenCaptcha("k", () => Promise.reject(new Error("sin red")))).toBeNull();
    const mudo: Turnstile = { render: () => "w2", remove: vi.fn() };
    const p = tokenCaptcha("k", () => Promise.resolve(mudo));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await p).toBeNull();
    expect(document.querySelector('[aria-label="Verificación de seguridad"]')).toBeNull();
  });
});
