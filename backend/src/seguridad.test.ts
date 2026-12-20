import { describe, expect, it } from "vitest";
import { crearApp } from "./crear-app.js";
import { depsDePrueba } from "./pruebas/dependencias.js";

describe("cabeceras de seguridad de la API", () => {
  it("todas las respuestas, incluidos los errores, llevan las cabeceras", async () => {
    const app = crearApp(depsDePrueba());
    for (const ruta of ["/api/health", "/api/no-existe"]) {
      const res = await app.request(ruta);
      expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
      expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=63072000");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      expect(res.headers.get("Permissions-Policy")).toContain("microphone=()");
    }
  });
});
