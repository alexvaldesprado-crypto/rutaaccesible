import type { NextConfig } from "next";
import { reescriturasApi } from "./lib/rewrites";
import { cabecerasSeguridad } from "./lib/seguridad";

const config: NextConfig = {
  reactStrictMode: true,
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
