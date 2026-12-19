import { createHash } from "node:crypto";

/** Redondea una coordenada a 3 decimales (~100 m) antes de enviarla a logs o al LLM (regla 6). */
export function redondear(coordenada: number): number {
  return Math.round(coordenada * 1_000) / 1_000;
}

/** Hash corto y no reversible de un identificador (IP, sesión) para claves y logs. */
export function hashCorto(valor: string): string {
  return createHash("sha256").update(valor).digest("hex").slice(0, 16);
}
