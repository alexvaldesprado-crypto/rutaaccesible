import type { NextConfig } from "next";
import { reescriturasApi } from "./lib/rewrites";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return reescriturasApi(process.env["BACKEND_URL"]);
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
