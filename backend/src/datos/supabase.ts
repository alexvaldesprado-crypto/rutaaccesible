import { leerEnv } from "../config/env.js";
import { fetchConReintentos } from "../lib/http.js";

/** Error de la base con su código SQLSTATE (p. ej. 22023 = parámetro inválido). */
export class ErrorBase extends Error {
  constructor(
    readonly codigo: string,
    readonly estadoHttp: number,
  ) {
    super(`Supabase ${estadoHttp} ${codigo}`);
    this.name = "ErrorBase";
  }
}

export type LlamarRpc = (nombre: string, args: Record<string, unknown>) => Promise<unknown>;

/** Llama una RPC de PostgREST con la service_role (solo backend), con timeout y reintentos. */
export function rpcSupabase(leer = leerEnv): LlamarRpc {
  return async (nombre, args) => {
    const url = leer("SUPABASE_URL");
    const clave = leer("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !clave) throw new ErrorBase("no_configurado", 503);
    const res = await fetchConReintentos(
      `${url.replace(/\/$/, "")}/rest/v1/rpc/${nombre}`,
      {
        method: "POST",
        headers: { apikey: clave, "Content-Type": "application/json" },
        body: JSON.stringify(args),
      },
      { intentos: 2, baseMs: 200, timeoutMs: 5_000 },
    );
    const cuerpo: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const codigo =
        cuerpo && typeof cuerpo === "object" && "code" in cuerpo
          ? String(cuerpo.code)
          : "desconocido";
      throw new ErrorBase(codigo, res.status);
    }
    return cuerpo;
  };
}

export interface RespuestaRest {
  status: number;
  cuerpo: unknown;
}

export type LlamarRest = (
  metodo: "GET" | "POST" | "DELETE",
  ruta: string,
  opciones?: { cuerpo?: unknown; prefer?: string },
) => Promise<RespuestaRest>;

/**
 * Acceso a tablas vía PostgREST con la service_role. Devuelve el status para que el llamador
 * distinga conflictos (409/23505) y claves foráneas (23503). Reintenta solo 429/5xx.
 */
export function restSupabase(leer = leerEnv): LlamarRest {
  return async (metodo, ruta, { cuerpo, prefer } = {}) => {
    const url = leer("SUPABASE_URL");
    const clave = leer("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !clave) throw new ErrorBase("no_configurado", 503);
    const headers: Record<string, string> = { apikey: clave, "Content-Type": "application/json" };
    if (prefer) headers["Prefer"] = prefer;
    const res = await fetchConReintentos(
      `${url.replace(/\/$/, "")}/rest/v1/${ruta}`,
      {
        method: metodo,
        headers,
        ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
      },
      { intentos: 2, baseMs: 200, timeoutMs: 5_000 },
    );
    return { status: res.status, cuerpo: await res.json().catch(() => null) };
  };
}

/** Código SQLSTATE de un error de PostgREST, si viene. */
export function codigoPostgrest(cuerpo: unknown): string | undefined {
  return cuerpo && typeof cuerpo === "object" && "code" in cuerpo ? String(cuerpo.code) : undefined;
}
