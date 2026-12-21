import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Navegacion } from "@/componentes/Navegacion";
import { AvisoVersion } from "@/componentes/AvisoVersion";
import { RegistrarServiceWorker } from "@/componentes/RegistrarServiceWorker";
import "./globals.css";

export const metadata: Metadata = {
  title: "RutaAccesible",
  description:
    "Encuentra estacionamientos reservados para personas con discapacidad y su estado estimado.",
  applicationName: "RutaAccesible",
  appleWebApp: { capable: true, title: "RutaAccesible", statusBarStyle: "default" },
  icons: { apple: "/iconos/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b5cad",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="min-h-dvh bg-fondo text-texto antialiased">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-primario focus:px-4 focus:py-3 focus:text-primario-texto"
        >
          Saltar al contenido
        </a>
        <Navegacion />
        {children}
        <footer className="mx-auto max-w-2xl px-4 pb-6 text-sm">
          <Link
            href="/privacidad"
            className="inline-flex min-h-toque items-center text-primario underline"
          >
            Privacidad y uso de datos
          </Link>
        </footer>
        <RegistrarServiceWorker />
        <AvisoVersion />
      </body>
    </html>
  );
}
