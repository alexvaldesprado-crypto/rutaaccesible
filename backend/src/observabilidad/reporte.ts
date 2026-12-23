/**
 * Reporte de observabilidad (ADR-14): agrega los logs JSON estructurados que el backend escribe en
 * cada turno (`turno_agente`), llamada al LLM (`llm`), tool (`tool`) y error (`error_*`). Función
 * pura para poder testearla; la usa `npm run obs:reporte` sobre los logs exportados de Vercel.
 */
export interface Evento {
  evento: string;
  [campo: string]: unknown;
}

/** Extrae los eventos de una línea de `vercel logs --json` o de una línea JSON propia. */
export function eventosDeLinea(linea: string): Evento[] {
  const obj = intentar(linea.trim());
  if (!obj) return [];
  if (typeof obj.evento === "string") return [obj as Evento];
  // `vercel logs --json` envuelve cada registro en {type, data:{message}}; --records-only, en {message}.
  const datos =
    obj.data && typeof obj.data === "object" ? (obj.data as Record<string, unknown>) : obj;
  const mensaje = typeof datos.message === "string" ? datos.message : "";
  return mensaje
    .split("\n")
    .map((l) => intentar(l.trim()))
    .filter((o): o is Evento => !!o && typeof o.evento === "string");
}

function intentar(texto: string): Record<string, unknown> | null {
  if (!texto.startsWith("{")) return null;
  try {
    const v: unknown = JSON.parse(texto);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function percentil(valores: number[], p: number): number | null {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const i = Math.min(orden.length - 1, Math.max(0, Math.ceil((p / 100) * orden.length) - 1));
  return orden[i] ?? null;
}

const contar = (xs: string[]) =>
  Object.fromEntries(
    Object.entries(
      xs.reduce<Record<string, number>>((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}),
    ).sort((a, b) => b[1] - a[1]),
  );

const suma = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);
const redondear = (x: number, d: number) => Number(x.toFixed(d));

export interface Reporte {
  eventos: Record<string, number>;
  turnos: {
    total: number;
    ok: number;
    latencia_ms: { p50: number | null; p95: number | null };
    iteraciones_promedio: number | null;
    tokens: { entrada: number; salida: number; cache_lectura: number; cache_escritura: number };
    /** Tokens de entrada servidos desde la caché de prompts sobre el total de entrada. */
    proporcion_cache: number | null;
    costo_usd: { total: number; promedio_por_turno: number | null };
    intenciones: Record<string, number>;
    resultados_evaluador: Record<string, number>;
  };
  llm: Record<
    string,
    { llamadas: number; ok: number; latencia_p50_ms: number | null; costo_usd: number }
  >;
  tools: Record<string, { llamadas: number; ok: number; latencia_p50_ms: number | null }>;
  errores: Record<string, number>;
}

export function generarReporte(eventos: Evento[]): Reporte {
  const turnos = eventos.filter((e) => e.evento === "turno_agente");
  const llm = eventos.filter((e) => e.evento === "llm");
  const tools = eventos.filter((e) => e.evento === "tool");
  const entrada = suma(turnos.map((t) => num(t.tokens_entrada)));
  const lectura = suma(turnos.map((t) => num(t.tokens_cache_lectura)));
  const escritura = suma(turnos.map((t) => num(t.tokens_cache_escritura)));
  const costo = suma(turnos.map((t) => num(t.costo_usd)));
  const totalEntrada = entrada + lectura + escritura;

  const agrupar = <T>(xs: Evento[], clave: (e: Evento) => string, f: (g: Evento[]) => T) =>
    Object.fromEntries(
      Object.entries(
        xs.reduce<Record<string, Evento[]>>((a, e) => {
          const k = clave(e);
          (a[k] ??= []).push(e);
          return a;
        }, {}),
      ).map(([k, g]) => [k, f(g)]),
    );
  const latencias = (g: Evento[]) =>
    g.map((e) => num(e.latencia_ms)).filter((x): x is number => x !== null);

  return {
    eventos: contar(eventos.map((e) => e.evento)),
    turnos: {
      total: turnos.length,
      ok: turnos.filter((t) => t.ok === true).length,
      latencia_ms: { p50: percentil(latencias(turnos), 50), p95: percentil(latencias(turnos), 95) },
      iteraciones_promedio: turnos.length
        ? redondear(suma(turnos.map((t) => num(t.iteraciones))) / turnos.length, 2)
        : null,
      tokens: {
        entrada,
        salida: suma(turnos.map((t) => num(t.tokens_salida))),
        cache_lectura: lectura,
        cache_escritura: escritura,
      },
      proporcion_cache: totalEntrada ? redondear(lectura / totalEntrada, 3) : null,
      costo_usd: {
        total: redondear(costo, 6),
        promedio_por_turno: turnos.length ? redondear(costo / turnos.length, 6) : null,
      },
      intenciones: contar(turnos.map((t) => String(t.intencion ?? "sin_intencion"))),
      resultados_evaluador: contar(turnos.map((t) => String(t.resultado ?? "sin_evaluar"))),
    },
    llm: agrupar(
      llm,
      (e) => `${String(e.etiqueta)} · ${String(e.modelo)}`,
      (g) => ({
        llamadas: g.length,
        ok: g.filter((e) => e.ok === true).length,
        latencia_p50_ms: percentil(latencias(g), 50),
        costo_usd: redondear(suma(g.map((e) => num(e.costo_usd))), 6),
      }),
    ),
    tools: agrupar(
      tools,
      (e) => String(e.nombre),
      (g) => ({
        llamadas: g.length,
        ok: g.filter((e) => e.ok === true).length,
        latencia_p50_ms: percentil(latencias(g), 50),
      }),
    ),
    errores: contar(eventos.filter((e) => e.evento.startsWith("error_")).map((e) => e.evento)),
  };
}

/**
 * Regla 6 (privacidad): ningún evento puede traer coordenadas con más de 3 decimales ni campos de
 * datos personales. Devuelve las infracciones encontradas (vacío = limpio).
 */
export function revisarPrivacidad(eventos: Evento[]): string[] {
  const prohibidos = [
    "email",
    "correo",
    "telefono",
    "nombre_usuario",
    "ip",
    "sesion_id",
    "usuario_id",
    "mensaje",
  ];
  const problemas: string[] = [];
  const revisar = (v: unknown, ruta: string) => {
    if (typeof v === "string" && /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/.test(v))
      problemas.push(`${ruta}: coordenada exacta`);
    if (
      typeof v === "number" &&
      /^(lat|lng|latitud|longitud)$/.test(ruta.split(".").pop() ?? "") &&
      !Number.isInteger(v * 1000)
    )
      problemas.push(`${ruta}: coordenada con más de 3 decimales`);
    if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        if (prohibidos.includes(k)) problemas.push(`${ruta}.${k}: campo personal`);
        revisar(x, `${ruta}.${k}`);
      }
  };
  eventos.forEach((e, i) => revisar(e, `#${i}(${e.evento})`));
  return problemas;
}
