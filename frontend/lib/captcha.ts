/**
 * CAPTCHA invisible con Cloudflare Turnstile antes de crear la sesión anónima (spec.md §3.1).
 * Supabase valida el token con la clave secreta, que vive solo en su panel; aquí solo va la
 * site key pública. Sin site key (desarrollo, CI) no hay CAPTCHA y la sesión se crea igual.
 *
 * Modo "interaction-only": casi siempre resuelve sin mostrar nada. Si Cloudflare sospecha, muestra
 * una casilla fija abajo; nunca hay puzzles de imágenes.
 */
export const ORIGEN_TURNSTILE = "https://challenges.cloudflare.com";
const SCRIPT = `${ORIGEN_TURNSTILE}/turnstile/v0/api.js?render=explicit`;
const LIMITE_MS = 60_000;

interface OpcionesTurnstile {
  sitekey: string;
  appearance: "interaction-only";
  language: string;
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
}

export interface Turnstile {
  render: (contenedor: HTMLElement, opciones: OpcionesTurnstile) => string | undefined;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export function siteKeyCaptcha(): string | undefined {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined;
}

let carga: Promise<Turnstile> | null = null;

function cargarTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  carga ??= new Promise<Turnstile>((resolver, rechazar) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () =>
      window.turnstile ? resolver(window.turnstile) : rechazar(new Error("sin turnstile"));
    s.onerror = () => {
      carga = null;
      rechazar(new Error("no cargó turnstile"));
    };
    document.head.appendChild(s);
  });
  return carga;
}

/** Resuelve un desafío y entrega el token (de un solo uso), o null si falla o vence. */
export async function tokenCaptcha(
  siteKey: string,
  cargar: () => Promise<Turnstile> = cargarTurnstile,
): Promise<string | null> {
  let ts: Turnstile;
  try {
    ts = await cargar();
  } catch {
    return null;
  }
  const caja = document.createElement("div");
  caja.setAttribute("role", "region");
  caja.setAttribute("aria-label", "Verificación de seguridad");
  caja.className = "fixed inset-x-0 bottom-4 z-50 flex justify-center";
  document.body.appendChild(caja);

  return new Promise<string | null>((resolver) => {
    let id: string | undefined;
    const terminar = (token: string | null) => {
      clearTimeout(reloj);
      if (id) ts.remove(id);
      caja.remove();
      resolver(token);
    };
    const reloj = setTimeout(() => terminar(null), LIMITE_MS);
    try {
      id = ts.render(caja, {
        sitekey: siteKey,
        appearance: "interaction-only",
        language: "es",
        callback: (t) => terminar(t),
        "error-callback": () => terminar(null),
        "expired-callback": () => terminar(null),
      });
    } catch {
      terminar(null);
    }
  });
}
