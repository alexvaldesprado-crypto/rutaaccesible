"use client";

import { useEffect, useEffectEvent } from "react";
import type { Posicion, Seguir } from "./ubicacion";

/**
 * Sigue la ubicación mientras `activo` y la pantalla esté visible: al ocultarse la pestaña o
 * bloquearse el teléfono se detiene el GPS (batería) y se retoma al volver.
 */
export function useSeguimiento(
  seguir: Seguir | undefined,
  activo: boolean,
  alCambiar: (p: Posicion) => void,
) {
  const cambio = useEffectEvent(alCambiar);
  useEffect(() => {
    if (!seguir || !activo) return;
    let parar: (() => void) | null = null;
    const iniciar = () => {
      parar ??= seguir((p) => cambio(p));
    };
    const detener = () => {
      parar?.();
      parar = null;
    };
    const alCambiarVisibilidad = () =>
      document.visibilityState === "hidden" ? detener() : iniciar();
    if (document.visibilityState !== "hidden") iniciar();
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      detener();
    };
  }, [seguir, activo]);
}
