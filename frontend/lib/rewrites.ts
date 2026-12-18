/** Reescribe /api/* al backend (mismo origen para el navegador). Sin BACKEND_URL no reescribe. */
export function reescriturasApi(backendUrl: string | undefined) {
  const base = backendUrl?.trim().replace(/\/+$/, "");
  if (!base) return [];
  return [{ source: "/api/:path*", destination: `${base}/api/:path*` }];
}
