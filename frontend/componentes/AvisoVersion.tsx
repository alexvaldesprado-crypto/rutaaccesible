"use client";

import { useEffect, useState } from "react";
import { hayVersionNueva, VERSION_WEB, versionPublicada } from "@/lib/version";

/**
 * Avisa cuando se publicó una versión nueva mientras la app seguía abierta (pestaña o PWA en
 * segundo plano): revisa al abrir y cada vez que la persona vuelve a la app.
 */
export function AvisoVersion({
  actual = VERSION_WEB,
  consultar = versionPublicada,
  recargar = () => window.location.reload(),
}: {
  actual?: string;
  consultar?: () => Promise<string | null>;
  recargar?: () => void;
}) {
  const [nueva, setNueva] = useState(false);

  useEffect(() => {
    if (actual === "local") return;
    let vigente = true;
    const revisar = () =>
      void consultar().then((publicada) => {
        if (vigente && hayVersionNueva(actual, publicada)) setNueva(true);
      });
    revisar();
    const alVolver = () => {
      if (document.visibilityState === "visible") revisar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vigente = false;
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [actual, consultar]);

  if (!nueva) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-lg border border-primario bg-white p-3 shadow-lg"
    >
      <p className="font-semibold">Hay una versión nueva de RutaAccesible.</p>
      <button
        type="button"
        onClick={recargar}
        className="min-h-toque shrink-0 rounded-md bg-primario px-4 font-semibold text-primario-texto"
      >
        Actualizar
      </button>
    </div>
  );
}
