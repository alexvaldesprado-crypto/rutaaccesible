/** fetch con timeout: aborta la petición si no responde a tiempo. */
export async function fetchConTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}

export interface OpcionesReintento {
  intentos?: number;
  baseMs?: number;
  timeoutMs?: number;
  esperar?: (ms: number) => Promise<void>;
  azar?: () => number;
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Reintenta solo en 429 y 5xx (y errores de red/timeout), con backoff exponencial + jitter. */
export async function fetchConReintentos(
  url: string,
  init: RequestInit,
  {
    intentos = 4,
    baseMs = 1_000,
    timeoutMs = 20_000,
    esperar = dormir,
    azar = Math.random,
  }: OpcionesReintento = {},
): Promise<Response> {
  let ultimoError: unknown;
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetchConTimeout(url, init, timeoutMs);
      if (res.status !== 429 && res.status < 500) return res;
      ultimoError = new Error(`HTTP ${res.status}`);
      if (i === intentos - 1) return res;
    } catch (err) {
      ultimoError = err;
      if (i === intentos - 1) throw err;
    }
    await esperar(baseMs * 2 ** i + azar() * baseMs);
  }
  throw ultimoError;
}
