"use client";

import { textoNorma } from "@/lib/plazas";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { InsigniaEstado } from "@/componentes/mapa/ListaPlazas";
import { NOMBRE_COMUNA } from "@/lib/alcance";
import {
  cargarDetalle,
  enlacesNavegacion,
  enviarReporte,
  ESTADOS_REPORTE,
  type DetallePlaza,
  type EstadoReporte,
  type FalloDetalle,
  type FalloReporte,
} from "@/lib/detalle";
import { haceCuanto } from "@/lib/formato";
import {
  cargarMetro,
  masCercanas,
  textoLineas,
  type EstacionMetro,
  type ResultadoMetro,
} from "@/lib/metro";
import { obtenerToken } from "@/lib/sesion";
import { DialogoConfirmacion } from "./DialogoConfirmacion";

export interface DependenciasDetalle {
  cargar: typeof cargarDetalle;
  enviar: typeof enviarReporte;
  token: typeof obtenerToken;
  nuevaClave: () => string;
  /** Red de Metro para mostrar la estación más cercana (opcional en los dobles de prueba). */
  metro?: () => Promise<ResultadoMetro>;
}

const REALES: DependenciasDetalle = {
  cargar: (id) => cargarDetalle(id),
  enviar: (p) => enviarReporte(p),
  token: obtenerToken,
  nuevaClave: () => crypto.randomUUID(),
  metro: cargarMetro,
};

const BOTON: Record<EstadoReporte, string> = {
  libre: "Libre",
  ocupado: "Ocupado",
  mal_uso: "Mal uso",
  inexistente: "No existe",
};
const EN_FRASE: Record<EstadoReporte, string> = {
  libre: "está libre",
  ocupado: "está ocupado",
  mal_uso: "la está usando alguien sin credencial",
  inexistente: "no existe",
};
const FALLO_DETALLE: Record<FalloDetalle, string> = {
  no_encontrado: "No encontramos este estacionamiento.",
  sin_red: "Sin conexión. Revisa tu red e inténtalo de nuevo.",
  servidor: "No pudimos cargar el estacionamiento. Inténtalo de nuevo en un momento.",
};
const FALLO_REPORTE: Record<FalloReporte, string> = {
  no_autenticado:
    "No pudimos crear tu sesión ni verificar que eres una persona. Inténtalo de nuevo.",
  demasiadas_solicitudes: "Llegaste al máximo de reportes por hora. Gracias por ayudar.",
  conflicto: "Este reporte ya se había enviado.",
  no_encontrado: "Este estacionamiento ya no está en el catálogo.",
  sin_red: "Sin conexión. Tu reporte no se envió; inténtalo de nuevo.",
  servidor: "No pudimos guardar tu reporte. Inténtalo de nuevo.",
};
const FUENTE: Record<string, string> = {
  osm: "OpenStreetMap",
  propio: "Verificada en terreno por RutaAccesible",
  municipal: "Municipalidad",
};

type Fase =
  | { tipo: "cargando" }
  | { tipo: "error"; fallo: FalloDetalle }
  | { tipo: "listo"; datos: DetallePlaza };

type Reporte =
  | { tipo: "cerrado" }
  | { tipo: "confirmando"; estado: EstadoReporte; clave: string; error?: FalloReporte }
  | { tipo: "enviando"; estado: EstadoReporte; clave: string }
  | { tipo: "enviado"; estado: EstadoReporte };

const boton = "min-h-toque rounded-md px-4 text-center font-semibold";

export function PantallaDetalle({ id, deps = REALES }: { id: string; deps?: DependenciasDetalle }) {
  const [fase, setFase] = useState<Fase>({ tipo: "cargando" });
  const [reporte, setReporte] = useState<Reporte>({ tipo: "cerrado" });
  const [red, setRed] = useState<EstacionMetro[]>([]);

  // Dato complementario: si la red de Metro no carga, la línea simplemente no aparece.
  useEffect(() => {
    let vigente = true;
    void deps.metro?.().then((r) => vigente && r.ok && setRed(r.estaciones));
    return () => {
      vigente = false;
    };
  }, [deps]);

  const aplicar = useCallback(
    (r: Awaited<ReturnType<typeof cargarDetalle>>) =>
      setFase(r.ok ? { tipo: "listo", datos: r.datos } : { tipo: "error", fallo: r.fallo }),
    [],
  );

  /** Recarga tras reintentar o reportar (fuera del efecto inicial). */
  const cargar = useCallback(async () => {
    setFase({ tipo: "cargando" });
    aplicar(await deps.cargar(id));
  }, [deps, id, aplicar]);

  useEffect(() => {
    let vigente = true;
    void deps.cargar(id).then((r) => vigente && aplicar(r));
    return () => {
      vigente = false;
    };
  }, [deps, id, aplicar]);

  const confirmar = async (estado: EstadoReporte, clave: string) => {
    setReporte({ tipo: "enviando", estado, clave });
    const token = await deps.token();
    const r = token
      ? await deps.enviar({ estacionamientoId: id, estado, idempotencyKey: clave, token })
      : ({ ok: false, fallo: "no_autenticado" } as const);
    if (r.ok || r.fallo === "conflicto") {
      setReporte({ tipo: "enviado", estado });
      void deps.cargar(id).then(aplicar);
    } else {
      // Se conserva la clave: si el primer envío sí llegó, reintentar no lo duplica.
      setReporte({ tipo: "confirmando", estado, clave, error: r.fallo });
    }
  };

  const volver = (
    <Link href="/" className={`${boton} inline-flex items-center border border-texto-suave`}>
      ← Volver al mapa
    </Link>
  );

  if (fase.tipo === "cargando") {
    return (
      <main id="contenido" aria-busy="true" className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
        <p role="status" className="sr-only">
          Cargando el estacionamiento…
        </p>
        <div aria-hidden="true" className="flex flex-col gap-3">
          <div className="h-8 w-3/4 animate-pulse rounded bg-superficie" />
          <div className="h-24 animate-pulse rounded bg-superficie" />
          <div className="h-12 animate-pulse rounded bg-superficie" />
        </div>
      </main>
    );
  }

  if (fase.tipo === "error") {
    return (
      <main id="contenido" className="mx-auto flex max-w-2xl flex-col items-start gap-4 p-4">
        {volver}
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-lg text-error">{FALLO_DETALLE[fase.fallo]}</p>
          {fase.fallo !== "no_encontrado" && (
            <button
              type="button"
              onClick={() => void cargar()}
              className={`${boton} bg-primario text-primario-texto`}
            >
              Reintentar
            </button>
          )}
        </div>
      </main>
    );
  }

  const p = fase.datos;
  const nav = enlacesNavegacion(p.lat, p.lng);
  // Solo si queda a una distancia caminable (≤ 1,5 km) del estacionamiento.
  const metroCerca = masCercanas(red, p, 1, 1_500)[0];
  const direccion = p.direccion ?? "Estacionamiento sin dirección registrada";
  const vigentes = Object.entries(p.reportes_vigentes).filter(([, n]) => n > 0);

  return (
    <main id="contenido" className="mx-auto flex max-w-2xl flex-col gap-5 p-4">
      <div>{volver}</div>
      <header>
        <h1 className="text-2xl font-bold">{direccion}</h1>
        <p className="text-texto-suave">
          {NOMBRE_COMUNA[p.comuna]}
          {p.categoria !== "publico" && p.capacidad
            ? ` · ${p.capacidad} ${p.capacidad === 1 ? "cupo" : "cupos"}`
            : ""}
        </p>
        {p.categoria === "publico" && (
          <div className="mt-2 rounded-lg border-2 border-primario p-3">
            <p className="font-semibold">{textoNorma(p)}.</p>
            <p className="mt-1 text-sm">
              Es un estacionamiento de uso público. La Ley 20.422 y la OGUC (art. 2.4.2) obligan a
              reservar cupos para personas con discapacidad según su tamaño, pero nadie ha
              confirmado aquí que existan. Si vas, repórtalo: tu reporte ayuda a verificarlo.
            </p>
          </div>
        )}
        <p className="text-sm text-texto-suave">Fuente: {FUENTE[p.fuente] ?? p.fuente}</p>
      </header>

      <section aria-labelledby="titulo-estado" className="rounded-lg bg-superficie p-4">
        <h2 id="titulo-estado" className="sr-only">
          Estado estimado
        </h2>
        <InsigniaEstado estado={p.estado_estimado} />
        {p.ultimo_reporte ? (
          <p className="mt-1">Último reporte {haceCuanto(p.ultimo_reporte)}.</p>
        ) : (
          <p className="mt-1">Aún no hay reportes; sé el primero.</p>
        )}
        {vigentes.length > 0 && (
          <p className="mt-1 text-sm text-texto-suave">
            Reportes de los últimos 45 min:{" "}
            {vigentes.map(([e, n]) => `${BOTON[e as EstadoReporte] ?? e} (${n})`).join(", ")}
          </p>
        )}
      </section>

      <section aria-labelledby="titulo-ir" className="flex flex-col gap-2">
        <h2 id="titulo-ir" className="text-lg font-semibold">
          Cómo llegar
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={nav.googleMaps}
            target="_blank"
            rel="noopener noreferrer"
            className={`${boton} grid place-items-center bg-primario text-primario-texto`}
          >
            Ir con Google Maps
          </a>
          <a
            href={nav.waze}
            target="_blank"
            rel="noopener noreferrer"
            className={`${boton} grid place-items-center bg-primario text-primario-texto`}
          >
            Ir con Waze
          </a>
        </div>
        {metroCerca && (
          <p>
            Metro más cercano: <strong>{metroCerca.nombre}</strong> (
            {textoLineas(metroCerca.lineas)}), a {metroCerca.distancia_m} m.
          </p>
        )}
      </section>

      <section aria-labelledby="titulo-reportar" className="flex flex-col gap-2">
        <h2 id="titulo-reportar" className="text-lg font-semibold">
          ¿Cómo está el estacionamiento ahora?
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {ESTADOS_REPORTE.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() =>
                setReporte({ tipo: "confirmando", estado: e, clave: deps.nuevaClave() })
              }
              className={`${boton} border-2 border-primario text-primario`}
            >
              {BOTON[e]}
            </button>
          ))}
        </div>
        {reporte.tipo === "enviado" && (
          <p role="status" className="font-semibold text-exito">
            Gracias: tu reporte «{BOTON[reporte.estado]}» quedó registrado.
          </p>
        )}
      </section>

      {(reporte.tipo === "confirmando" || reporte.tipo === "enviando") && (
        <DialogoConfirmacion
          titulo="Confirma tu reporte"
          onCerrar={() => reporte.tipo === "confirmando" && setReporte({ tipo: "cerrado" })}
        >
          <p className="mt-2">
            Vas a informar que{" "}
            {p.direccion ? (
              <>
                el estacionamiento de <strong>{p.direccion}</strong>
              </>
            ) : (
              <>
                este estacionamiento de <strong>{NOMBRE_COMUNA[p.comuna]}</strong> (sin dirección
                registrada)
              </>
            )}{" "}
            {EN_FRASE[reporte.estado]}.
          </p>
          {reporte.tipo === "confirmando" && reporte.error && (
            <p role="alert" className="mt-2 text-error">
              {FALLO_REPORTE[reporte.error]}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setReporte({ tipo: "cerrado" })}
              disabled={reporte.tipo === "enviando"}
              className={`${boton} border border-texto-suave`}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void confirmar(reporte.estado, reporte.clave)}
              disabled={reporte.tipo === "enviando"}
              aria-busy={reporte.tipo === "enviando"}
              className={`${boton} bg-primario text-primario-texto disabled:opacity-70`}
            >
              {reporte.tipo === "enviando" ? "Enviando…" : `Confirmar: ${BOTON[reporte.estado]}`}
            </button>
          </div>
        </DialogoConfirmacion>
      )}
    </main>
  );
}
