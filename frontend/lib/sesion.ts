import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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
 * reutiliza después; la auth definitiva llega en la fase 3 sin cambiar el contrato de la API.
 */
export async function obtenerToken(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.access_token;
  const { data: nueva, error } = await sb.auth.signInAnonymously();
  return error ? null : (nueva.session?.access_token ?? null);
}
