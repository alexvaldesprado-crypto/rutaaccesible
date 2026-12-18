import { leerEnv } from "../config/env.js";
import { fetchConTimeout } from "../lib/http.js";

export type EstadoCheck = "ok" | "error" | "no_configurado";
export type Check = () => Promise<EstadoCheck>;

export interface ChecksSalud {
  db: Check;
  redis: Check;
  llm: Check;
}

export const TIMEOUT_CHECK_MS = 3_000;

type Leer = (nombre: string) => string | undefined;

/** Ejecuta una sonda HTTP: ok si responde 2xx a tiempo; nunca lanza. */
async function sondear(
  nombre: string,
  url: string,
  init: RequestInit,
  aceptar: (res: Response) => Promise<boolean> = async (res) => res.ok,
): Promise<EstadoCheck> {
  try {
    const res = await fetchConTimeout(url, init, TIMEOUT_CHECK_MS);
    if (await aceptar(res)) return "ok";
    registrarFallo(nombre, `http_${res.status}`);
    return "error";
  } catch (err) {
    registrarFallo(nombre, err instanceof Error ? err.name : "desconocido");
    return "error";
  }
}

/** Log JSON sin URLs ni credenciales: solo el check y el tipo de fallo. */
function registrarFallo(check: string, motivo: string): void {
  console.warn(JSON.stringify({ evento: "health_check_fallo", check, motivo }));
}

/** Supabase: PostgREST responde solo si la base está accesible. */
export function checkDb(leer: Leer = leerEnv): Check {
  return async () => {
    const url = leer("SUPABASE_URL");
    const clave = leer("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !clave) return "no_configurado";
    return sondear("db", `${url.replace(/\/$/, "")}/rest/v1/`, { headers: { apikey: clave } });
  };
}

/** Upstash Redis: PING por la API REST. */
export function checkRedis(leer: Leer = leerEnv): Check {
  return async () => {
    const url = leer("UPSTASH_REDIS_REST_URL");
    const token = leer("UPSTASH_REDIS_REST_TOKEN");
    if (!url || !token) return "no_configurado";
    return sondear(
      "redis",
      `${url.replace(/\/$/, "")}/ping`,
      { headers: { Authorization: `Bearer ${token}` } },
      async (res) => res.ok && ((await res.json()) as { result?: unknown }).result === "PONG",
    );
  };
}

/** Claude API: listar modelos valida la clave sin consumir tokens. */
export function checkLlm(leer: Leer = leerEnv): Check {
  return async () => {
    const clave = leer("ANTHROPIC_API_KEY");
    if (!clave) return "no_configurado";
    return sondear("llm", "https://api.anthropic.com/v1/models?limit=1", {
      headers: { "x-api-key": clave, "anthropic-version": "2023-06-01" },
    });
  };
}

export function checksReales(): ChecksSalud {
  return { db: checkDb(), redis: checkRedis(), llm: checkLlm() };
}
