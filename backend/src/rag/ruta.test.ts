import { describe, expect, it, vi } from "vitest";
import { crearApp } from "../crear-app.js";
import { depsDePrueba } from "../pruebas/dependencias.js";
import type { PreguntarGuia } from "./servicio.js";

function app(preguntarGuia?: PreguntarGuia) {
  return crearApp(depsDePrueba(preguntarGuia ? { preguntarGuia } : {}));
}
const post = (a: ReturnType<typeof app>, cuerpo: unknown) =>
  a.request("/api/rag/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });

describe("POST /api/rag/ask", () => {
  it("responde {respuesta, citas}", async () => {
    const preguntar = vi.fn<PreguntarGuia>(async () => ({
      ok: true,
      modo: "hibrido",
      cache: false,
      datos: {
        respuesta: "Según la Ley 20.422…",
        citas: [
          {
            slug: "normativa-ley-20422",
            titulo: "Ley 20.422",
            fuente_url: "https://www.bcn.cl/leychile/navegar?idNorma=1010903",
            fragmento: "…",
          },
        ],
      },
    }));
    const res = await post(app(preguntar), { pregunta: "  ¿Qué dice la ley?  " });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toMatchObject({
      respuesta: "Según la Ley 20.422…",
      citas: [{ slug: "normativa-ley-20422" }],
    });
    expect(preguntar).toHaveBeenCalledWith("¿Qué dice la ley?");
  });

  it.each([{}, { pregunta: "ab" }, { pregunta: "x".repeat(501) }, "no es json"])(
    "rechaza un cuerpo inválido: %j",
    async (cuerpo) => {
      const res = await post(app(), cuerpo);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        ok: false,
        error: { codigo: "parametros_invalidos" },
      });
    },
  );

  it("un rechazo de seguridad devuelve 422", async () => {
    const res = await post(
      app(async () => ({ ok: false, fallo: "rechazado" })),
      { pregunta: "¿algo?" },
    );
    expect(res.status).toBe(422);
  });

  it("LLM o base caídos: 503 sin detalles internos", async () => {
    const caido = await post(
      app(async () => ({ ok: false, fallo: "no_disponible" })),
      { pregunta: "¿algo?" },
    );
    expect(caido.status).toBe(503);
    const roto = await post(
      app(async () => {
        throw new Error("Supabase 500 secreto");
      }),
      { pregunta: "¿algo?" },
    );
    expect(roto.status).toBe(503);
    expect(JSON.stringify(await roto.json())).not.toContain("secreto");
  });

  it("aplica el rate limit público por IP", async () => {
    const a = crearApp(
      depsDePrueba({
        limitePublico: async () => ({
          permitido: false,
          restante: 0,
          reinicioMs: Date.now() + 5_000,
        }),
      }),
    );
    expect((await post(a, { pregunta: "¿algo?" })).status).toBe(429);
  });
});
