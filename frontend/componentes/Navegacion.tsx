"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ENLACES = [
  {
    href: "/",
    texto: "Mapa",
    activo: (r: string) => r === "/" || r.startsWith("/estacionamiento"),
  },
  { href: "/guia", texto: "Guía", activo: (r: string) => r.startsWith("/guia") },
  { href: "/asistente", texto: "Asistente", activo: (r: string) => r.startsWith("/asistente") },
];

/** Navegación principal entre pantallas; la actual se marca con aria-current. */
export function Navegacion() {
  const ruta = usePathname() ?? "/";
  return (
    <nav aria-label="Principal" className="border-b border-superficie bg-fondo">
      <ul className="mx-auto flex max-w-2xl gap-1 px-4 sm:gap-2">
        <li className="mr-auto flex items-center gap-2 font-bold text-primario">
          <Image src="/iconos/icono-192.png" alt="" width={32} height={32} unoptimized />
          {/* En teléfonos el nombre se oculta a la vista (no cabe con 3 enlaces) pero se sigue leyendo. */}
          <span className="sr-only sm:not-sr-only">RutaAccesible</span>
        </li>
        {ENLACES.map((e) => {
          const activo = e.activo(ruta);
          return (
            <li key={e.href}>
              <Link
                href={e.href}
                aria-current={activo ? "page" : undefined}
                className={`inline-flex min-h-toque items-center border-b-4 px-2 font-semibold sm:px-3 ${
                  activo ? "border-primario text-primario" : "border-transparent text-texto"
                }`}
              >
                {e.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
