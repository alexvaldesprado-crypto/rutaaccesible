import { describe, expect, it } from "vitest";
import { cabecerasSeguridad, politicaContenido } from "./seguridad";

const directiva = (csp: string, nombre: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${nombre} `))
    ?.split(" ")
    .slice(1) ?? [];

describe("cabeceras de seguridad", () => {
  const prod = politicaContenido({ supabaseUrl: "https://abc.supabase.co/", desarrollo: false });

  it("CSP de producción: sin eval, sin marcos ni plugins, solo los orígenes necesarios", () => {
    expect(directiva(prod, "script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directiva(prod, "connect-src")).toEqual([
      "'self'",
      "https://tiles.openfreemap.org",
      "https://abc.supabase.co",
    ]);
    expect(directiva(prod, "frame-ancestors")).toEqual(["'none'"]);
    expect(directiva(prod, "object-src")).toEqual(["'none'"]);
    expect(prod).toContain("upgrade-insecure-requests");
  });

  it("con CAPTCHA permite solo el script y el marco de Turnstile", () => {
    const sin = politicaContenido({ supabaseUrl: undefined, desarrollo: false });
    expect(directiva(sin, "frame-src")).toEqual([]);
    const con = politicaContenido({ supabaseUrl: undefined, desarrollo: false, captcha: true });
    expect(directiva(con, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
    ]);
    expect(directiva(con, "frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    expect(directiva(con, "connect-src")).not.toContain("https://challenges.cloudflare.com");
  });

  it("en desarrollo permite eval y websockets de recarga; sin URL de Supabase no la inventa", () => {
    const dev = politicaContenido({ supabaseUrl: undefined, desarrollo: true });
    expect(directiva(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directiva(dev, "connect-src")).toEqual([
      "'self'",
      "https://tiles.openfreemap.org",
      "ws:",
    ]);
    expect(dev).not.toContain("upgrade-insecure-requests");
  });

  it("HSTS, nosniff, referrer y permisos: solo ubicación y micrófono propios", () => {
    const h = Object.fromEntries(
      cabecerasSeguridad({ supabaseUrl: undefined, desarrollo: false }).map((c) => [
        c.key,
        c.value,
      ]),
    );
    expect(h["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("geolocation=(self)");
    expect(h["Permissions-Policy"]).toContain("microphone=(self)");
    expect(h["Permissions-Policy"]).toContain("camera=()");
  });
});
