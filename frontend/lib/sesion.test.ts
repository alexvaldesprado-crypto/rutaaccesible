import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

import { obtenerToken } from "./sesion";

const sinSesion = { data: { session: null } };
const nueva = { data: { session: { access_token: "jwt-nuevo" } }, error: null };

describe("sesión anónima con CAPTCHA", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-publica-de-prueba");
    auth.getSession.mockResolvedValue(sinSesion);
    auth.signInAnonymously.mockResolvedValue(nueva);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("reutiliza la sesión existente sin pedir CAPTCHA", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "jwt-viejo" } } });
    const captcha = vi.fn();
    expect(await obtenerToken(captcha)).toBe("jwt-viejo");
    expect(captcha).not.toHaveBeenCalled();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("sin site key crea la sesión sin CAPTCHA", async () => {
    const captcha = vi.fn();
    expect(await obtenerToken(captcha)).toBe("jwt-nuevo");
    expect(captcha).not.toHaveBeenCalled();
    expect(auth.signInAnonymously).toHaveBeenCalledWith(undefined);
  });

  it("con site key envía el token del CAPTCHA a Supabase; dos llamadas a la vez, un solo desafío", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    const captcha = vi.fn().mockResolvedValue("tok");
    const [a, b] = await Promise.all([obtenerToken(captcha), obtenerToken(captcha)]);
    expect([a, b]).toEqual(["jwt-nuevo", "jwt-nuevo"]);
    expect(captcha).toHaveBeenCalledTimes(1);
    expect(captcha).toHaveBeenCalledWith("site");
    expect(auth.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: "tok" } });
  });

  it("si el CAPTCHA falla no intenta crear la sesión", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    expect(await obtenerToken(() => Promise.resolve(null))).toBeNull();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("si Supabase rechaza el token devuelve null", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    auth.signInAnonymously.mockResolvedValue({
      data: { session: null },
      error: new Error("captcha"),
    });
    expect(await obtenerToken(() => Promise.resolve("tok"))).toBeNull();
  });
});
