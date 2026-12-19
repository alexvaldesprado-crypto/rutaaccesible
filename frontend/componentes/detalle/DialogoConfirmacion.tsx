"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Diálogo modal accesible: foco al abrir, Escape cierra, Tab no sale del diálogo. */
export function DialogoConfirmacion({
  titulo,
  children,
  onCerrar,
}: {
  titulo: string;
  children: ReactNode;
  onCerrar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.querySelector<HTMLElement>("button")?.focus();
    return () => previo?.focus();
  }, []);

  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCerrar();
      return;
    }
    if (e.key !== "Tab" || !caja.current) return;
    const focos = [...caja.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
    const [primero, ultimo] = [focos[0], focos.at(-1)];
    if (!primero || !ultimo) return;
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/50 p-4 sm:place-items-center">
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-dialogo"
        onKeyDown={teclas}
        className="w-full max-w-md rounded-lg bg-fondo p-5 shadow-xl"
      >
        <h2 id="titulo-dialogo" className="text-xl font-bold">
          {titulo}
        </h2>
        {children}
      </div>
    </div>
  );
}
