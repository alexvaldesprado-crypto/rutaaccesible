import { leerEnv } from "../config/env.js";

/** Tres roles del agente (spec.md §7); el modelo de cada uno se cambia por variable de entorno. */
export type Rol = "router" | "respuesta" | "evaluador";

const POR_DEFECTO: Record<Rol, string> = {
  router: "claude-haiku-5-5",
  respuesta: "claude-sonnet-5-5",
  evaluador: "claude-haiku-5-5",
};
const VARIABLE: Record<Rol, string> = {
  router: "MODELO_ROUTER",
  respuesta: "MODELO_RESPUESTA",
  evaluador: "MODELO_EVALUADOR",
};

export function modeloPara(rol: Rol, leer = leerEnv): string {
  return leer(VARIABLE[rol]) || POR_DEFECTO[rol];
}

/** US$ por millón de tokens (precios de lista de la API, 2026). Solo para estimar costo en logs. */
const PRECIOS: Record<string, { entrada: number; salida: number; cacheLectura: number }> = {
  "claude-haiku-5-5": { entrada: 0.1, salida: 0.5, cacheLectura: 0.01 },
  "claude-sonnet-5-5": { entrada: 2, salida: 10, cacheLectura: 0.1 },
  "claude-opus-5-5": { entrada: 4, salida: 20, cacheLectura: 0.2 },
};

export interface Uso {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** Costo estimado en US$; null si el modelo no está en la tabla. */
export function costoUsd(modelo: string, uso: Uso): number | null {
  const p = PRECIOS[modelo];
  if (!p) return null;
  const lectura = uso.cache_read_input_tokens ?? 0;
  // Escritura de caché: 1,25 × el precio de entrada.
  const escritura = (uso.cache_creation_input_tokens ?? 0) * 1.25;
  const usd =
    ((uso.input_tokens + escritura) * p.entrada +
      lectura * p.cacheLectura +
      uso.output_tokens * p.salida) /
    1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

/**
 * Sonnet 5.5 admite fallback del lado del servidor si un clasificador rechaza la petición
 * (`fallbacks: "default"`); Haiku 5.5 no lo tiene.
 */
export function admiteFallback(modelo: string): boolean {
  return modelo.startsWith("claude-sonnet-5-5");
}
