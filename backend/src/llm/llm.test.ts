import { Anthropic } from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { crearLlm, type ParsearMensaje, type RegistroLlm } from "./llm.js";
import { costoUsd, modeloPara } from "./modelos.js";

const esquema = z.object({
  intencion: z.enum(["estacionamiento", "lugar"]),
  necesita_tools: z.boolean(),
});
const USO = { input_tokens: 1_000, output_tokens: 100, cache_read_input_tokens: 0 };
const PREGUNTA_PRIVADA = "estoy en -33.41751, -70.60652, ¿dónde estaciono?";

function preparar(
  respuesta: Awaited<ReturnType<ParsearMensaje>> | Error,
  env: Record<string, string> = {},
) {
  const registros: RegistroLlm[] = [];
  const parsear = vi.fn<ParsearMensaje>(async () => {
    if (respuesta instanceof Error) throw respuesta;
    return respuesta;
  });
  let t = 1_000;
  const llm = crearLlm({
    parsear,
    leer: (n) => env[n],
    registrar: (r) => registros.push(r),
    ahora: () => (t += 250),
  });
  const pedir = (rol: "router" | "respuesta" = "router") =>
    llm.json({
      rol,
      etiqueta: "prueba",
      sistema: "sistema",
      mensajes: [{ role: "user", content: PREGUNTA_PRIVADA }],
      esquema,
    });
  return { parsear, registros, pedir };
}

describe("crearLlm().json", () => {
  it("devuelve la salida validada y registra tokens, latencia y costo sin el contenido", async () => {
    const { pedir, registros, parsear } = preparar({
      model: "claude-haiku-5-5",
      stop_reason: "end_turn",
      usage: USO,
      parsed_output: { intencion: "estacionamiento", necesita_tools: true },
    });
    expect(await pedir()).toEqual({
      ok: true,
      datos: { intencion: "estacionamiento", necesita_tools: true },
    });
    const params = parsear.mock.calls[0]?.[0];
    expect(params?.model).toBe("claude-haiku-5-5");
    expect(params?.max_tokens).toBe(1_024);
    expect(params?.output_config?.effort).toBe("low");
    expect(params).not.toHaveProperty("fallbacks");
    expect(registros[0]).toMatchObject({
      evento: "llm",
      rol: "router",
      ok: true,
      tokens_entrada: 1_000,
      tokens_salida: 100,
      latencia_ms: 250,
      costo_usd: 0.00015,
    });
    expect(JSON.stringify(registros)).not.toContain("-33.41751");
  });

  it("Sonnet 5.5 sin fallback: un rechazo de seguridad no se reintenta en otro modelo", async () => {
    const { pedir, parsear } = preparar(
      { model: "claude-sonnet-5-5", stop_reason: "refusal", usage: USO, parsed_output: null },
      { MODELO_RESPUESTA: "claude-sonnet-5-5" },
    );
    expect(await pedir("respuesta")).toEqual({ ok: false, fallo: "rechazado" });
    expect(parsear).toHaveBeenCalledOnce();
    const params = parsear.mock.calls[0]?.[0];
    expect(params).toMatchObject({ model: "claude-sonnet-5-5", max_tokens: 2_048 });
    expect(params).not.toHaveProperty("fallbacks");
    expect(params).not.toHaveProperty("betas");
  });

  it.each([
    ["rechazado", { stop_reason: "refusal", parsed_output: null }],
    ["truncado", { stop_reason: "max_tokens", parsed_output: null }],
    ["invalido", { stop_reason: "end_turn", parsed_output: { intencion: "otra" } }],
  ])("%s", async (fallo, r) => {
    const { pedir, registros } = preparar({ model: "claude-haiku-5-5", usage: USO, ...r });
    expect(await pedir()).toEqual({ ok: false, fallo });
    expect(registros[0]).toMatchObject({ ok: false, fallo });
  });

  it("si la API falla: no_disponible, sin filtrar el error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { pedir, registros } = preparar(new Error("socket hang up con datos internos"));
    expect(await pedir()).toEqual({ ok: false, fallo: "no_disponible" });
    expect(registros[0]).toMatchObject({ ok: false, fallo: "no_disponible", costo_usd: null });
  });

  it("si la salida no cumple el esquema Zod (error del helper de parse): invalido, no red", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { pedir, registros } = preparar(
      new Anthropic.AnthropicError("Failed to parse structured output: too_big"),
    );
    expect(await pedir()).toEqual({ ok: false, fallo: "invalido" });
    expect(registros[0]).toMatchObject({ ok: false, fallo: "invalido" });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('"tipo":"salida_invalida"'));
  });

  it("sin clave: no_configurado y no llama a nada", async () => {
    const llm = crearLlm({ parsear: null, leer: () => undefined, registrar: () => undefined });
    expect(
      await llm.json({ rol: "router", etiqueta: "x", sistema: "s", mensajes: [], esquema }),
    ).toEqual({
      ok: false,
      fallo: "no_configurado",
    });
  });
});

describe("modelos", () => {
  it("modelos por defecto según spec.md §7 y reemplazables por variable", () => {
    const sin = () => undefined;
    expect(modeloPara("router", sin)).toBe("claude-haiku-5-5");
    expect(modeloPara("respuesta", sin)).toBe("claude-sonnet-5-5");
    expect(modeloPara("evaluador", sin)).toBe("claude-haiku-5-5");
    expect(
      modeloPara("respuesta", (n) => (n === "MODELO_RESPUESTA" ? "claude-haiku-5-5" : undefined)),
    ).toBe("claude-haiku-5-5");
  });

  it("costo estimado con caché y modelo desconocido", () => {
    expect(
      costoUsd("claude-sonnet-5-5", {
        input_tokens: 10_000,
        output_tokens: 1_000,
        cache_read_input_tokens: 5_000,
      }),
    ).toBe(0.0305);
    expect(costoUsd("modelo-x", USO)).toBeNull();
  });
});
