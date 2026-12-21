/**
 * Cabeceras de seguridad del frontend (spec.md §8). Función pura para poder testearla; se aplica en
 * next.config.ts a todas las rutas.
 *
 * Decisión: script-src admite 'unsafe-inline' porque Next inyecta scripts en línea para hidratar las
 * páginas estáticas. La alternativa (nonce por petición) obliga a renderizar cada página en el
 * servidor, sin caché de la CDN. La CSP igual bloquea scripts de otros orígenes, eval en producción,
 * plugins, marcos y envíos de formularios a terceros.
 */
const MAPA_BASE = "https://tiles.openfreemap.org";
// Cloudflare Turnstile (CAPTCHA invisible): su script y su marco. Solo si hay site key.
const TURNSTILE = "https://challenges.cloudflare.com";

function origen(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function politicaContenido({
  supabaseUrl,
  desarrollo,
  captcha = false,
}: {
  supabaseUrl: string | undefined;
  desarrollo: boolean;
  captcha?: boolean;
}): string {
  const supabase = origen(supabaseUrl);
  const directivas: Record<string, string[]> = {
    "default-src": ["'self'"],
    // En desarrollo, React necesita eval para recargar en caliente.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(desarrollo ? ["'unsafe-eval'"] : []),
      ...(captcha ? [TURNSTILE] : []),
    ],
    // MapLibre y los colores de las líneas de Metro usan estilos en línea.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", MAPA_BASE],
    "font-src": ["'self'", "data:"],
    "connect-src": [
      "'self'",
      MAPA_BASE,
      ...(supabase ? [supabase] : []),
      ...(desarrollo ? ["ws:"] : []),
    ],
    ...(captcha ? { "frame-src": [TURNSTILE] } : {}),
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  };
  const texto = Object.entries(directivas).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!desarrollo) texto.push("upgrade-insecure-requests");
  return texto.join("; ");
}

export function cabecerasSeguridad(opciones: {
  supabaseUrl: string | undefined;
  desarrollo: boolean;
  captcha?: boolean;
}): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: politicaContenido(opciones) },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value: "geolocation=(self), microphone=(self), camera=(), payment=(), usb=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
