"use client";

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
      <ul className="mx-auto flex max-w-2xl gap-2 px-4">
        <li className="mr-auto flex items-center font-bold text-primario">RutaAccesible</li>
        {ENLACES.map((e) => {
          const activo = e.activo(ruta);
          return (
            <li key={e.href}>
              <Link
                href={e.href}
                aria-current={activo ? "page" : undefined}
                className={`inline-flex min-h-toque items-center border-b-4 px-3 font-semibold ${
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
