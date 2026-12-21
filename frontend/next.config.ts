import type { NextConfig } from "next";
import { reescriturasApi } from "./lib/rewrites";
import { cabecerasSeguridad } from "./lib/seguridad";

const config: NextConfig = {
  reactStrictMode: true,
  // Commit del despliegue, fijado en el build: la app lo compara con /version para avisar
  // cuando hay una versión nueva (una pestaña o PWA abierta sigue con el JS anterior).
  env: {
    NEXT_PUBLIC_VERSION_WEB: (process.env["VERCEL_GIT_COMMIT_SHA"] ?? "local").slice(0, 7),
  },
  poweredByHeader: false,
  async rewrites() {
    return reescriturasApi(process.env["BACKEND_URL"]);
  },
  async redirects() {
    // La pantalla se llamaba /plaza/:id; "plaza" ahora se reserva para espacios públicos.
    return [{ source: "/plaza/:id", destination: "/estacionamiento/:id", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: cabecerasSeguridad({
          supabaseUrl: process.env["NEXT_PUBLIC_SUPABASE_URL"],
          desarrollo: process.env.NODE_ENV !== "production",
          captcha: Boolean(process.env["NEXT_PUBLIC_TURNSTILE_SITE_KEY"]),
        }),
      },
      {
        // El Service Worker nunca se cachea: así cada despliegue lo actualiza.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default config;
