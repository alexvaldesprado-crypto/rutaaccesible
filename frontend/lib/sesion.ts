import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { siteKeyCaptcha, tokenCaptcha } from "./captcha";

let cliente: SupabaseClient | null = null;

function supabase(): SupabaseClient | null {
  // Valores públicos por diseño (URL y clave publishable); se incrustan en el build.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !clave) return null;
  cliente ??= createClient(url, clave, { auth: { persistSession: true, autoRefreshToken: true } });
  return cliente;
}

/**
 * Token para reportar. En el MVP (ADR-12) se crea una sesión anónima al primer reporte y se
 * reutiliza después; la auth definitiva queda pendiente sin cambiar el contrato de la API.
 * Antes de crearla se resuelve el CAPTCHA invisible (Turnstile) si hay site key. Las llamadas
 * simultáneas comparten el mismo intento para no pedir dos desafíos.
 */
let creando: Promise<string | null> | null = null;

export async function obtenerToken(
  captcha: (siteKey: string) => Promise<string | null> = tokenCaptcha,
): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.access_token;
  creando ??= crearSesion(sb, captcha).finally(() => {
    creando = null;
  });
  return creando;
}

async function crearSesion(
  sb: SupabaseClient,
  captcha: (siteKey: string) => Promise<string | null>,
): Promise<string | null> {
  const siteKey = siteKeyCaptcha();
  let captchaToken: string | undefined;
  if (siteKey) {
    const t = await captcha(siteKey);
    if (!t) return null;
    captchaToken = t;
  }
  const { data, error } = await sb.auth.signInAnonymously(
    captchaToken ? { options: { captchaToken } } : undefined,
  );
  return error ? null : (data.session?.access_token ?? null);
}
