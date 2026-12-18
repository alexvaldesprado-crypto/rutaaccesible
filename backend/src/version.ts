/** Versión de la API. El SHA corto del commit lo agrega Vercel en producción. */
export const VERSION_API = "0.1.0";

export function versionCompleta(sha = process.env["VERCEL_GIT_COMMIT_SHA"]): string {
  return sha ? `${VERSION_API}+${sha.slice(0, 7)}` : VERSION_API;
}
