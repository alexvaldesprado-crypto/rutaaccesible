/** fetch con timeout: aborta la petición si no responde a tiempo. */
export async function fetchConTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}
