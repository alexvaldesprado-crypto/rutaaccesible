import type { MetadataRoute } from "next";

/** Se sirve como /manifest.webmanifest. Íconos generados desde assets/ (npm run identidad -w frontend). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RutaAccesible",
    short_name: "RutaAccesible",
    description:
      "Estacionamientos reservados para personas con discapacidad en Santiago Centro, Providencia, Las Condes y Ñuñoa.",
    lang: "es-CL",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0b5cad",
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/iconos/icono-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
