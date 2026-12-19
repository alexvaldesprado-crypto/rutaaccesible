import type { NextConfig } from "next";
import { reescriturasApi } from "./lib/rewrites";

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
