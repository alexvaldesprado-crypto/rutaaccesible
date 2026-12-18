"use client";

import { useCallback, useEffect, useState } from "react";
import { consultarSalud, type EstadoConexion } from "@/lib/salud";

const TEXTOS: Record<EstadoConexion, string> = {
  cargando: "Comprobando la conexión con el servicio…",
  disponible: "El servicio está disponible.",
  limitado: "El servicio funciona, pero algunas funciones podrían fallar.",
  error: "No pudimos conectar con el servicio. Revisa tu conexión e inténtalo de nuevo.",
};

export function EstadoServicio({
  consultar = consultarSalud,
}: {
  consultar?: typeof consultarSalud;
}) {
  const [estado, setEstado] = useState<EstadoConexion>("cargando");

  const comprobar = useCallback(() => {
    setEstado("cargando");
    void consultar().then(setEstado);
  }, [consultar]);

  useEffect(() => {
    let vigente = true;
    void consultar().then((e) => {
      if (vigente) setEstado(e);
    });
    return () => {
      vigente = false;
    };
  }, [consultar]);

  return (
    <section
      aria-labelledby="titulo-estado"
      aria-busy={estado === "cargando"}
      className="rounded-lg border border-superficie p-4"
    >
      <h2 id="titulo-estado" className="text-xl font-semibold">
        Estado del servicio
      </h2>
      <p
        role="status"
        className={
          estado === "error"
            ? "mt-2 text-error"
            : estado === "disponible"
              ? "mt-2 text-exito"
              : "mt-2 text-texto-suave"
        }
      >
        {TEXTOS[estado]}
      </p>
      {estado === "error" && (
        <button
          type="button"
          onClick={comprobar}
          className="mt-3 min-h-toque min-w-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
        >
          Reintentar
        </button>
      )}
    </section>
  );
}
