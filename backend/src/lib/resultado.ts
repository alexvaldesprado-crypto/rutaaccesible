/** Error tipado que viaja al cliente: nunca incluye stack traces. */
export interface ErrorApi {
  codigo: string;
  mensaje: string;
}

export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: ErrorApi };

export function exito<T>(datos: T): Resultado<T> {
  return { ok: true, datos };
}

export function fallo(codigo: string, mensaje: string): Resultado<never> {
  return { ok: false, error: { codigo, mensaje } };
}
