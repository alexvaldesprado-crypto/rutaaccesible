"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  CENTRO_COMUNA,
  COMUNAS_POR_NOMBRE,
  dentroDelAlcance,
  etiquetaZona,
  NOMBRE_ALCANCE,
  NOMBRE_COMUNA,
  type Comuna,
} from "@/lib/alcance";
import { distancia } from "@/lib/formato";
import {
  AVISOS,
  NOMBRE_TIPO,
  TIPOS_GUIA,
  enlaceMapa,
  pedirBencineras,
  pedirLugares,
  pedirTrafico,
  type Bencineras,
  type FalloGuia,
  type LugarGuia,
  type Punto,
  type Resultado,
  type TipoGuia,
  type Trafico,
} from "@/lib/guia";
import { metrosEntre } from "@/lib/metro";
import {
  obtenerUbicacion,
  seguirUbicacion,
  UMBRAL_NUEVA_BUSQUEDA_M,
  type Seguir,
  type Ubicacion,
} from "@/lib/ubicacion";
import { avisoLocal, avisoVisto, TEXTO_AVISO_UBICACION, type Aviso } from "@/lib/avisos";
import { useSeguimiento } from "@/lib/useSeguimiento";

export interface DependenciasGuia {
  ubicar: () => Promise<Ubicacion>;
  lugares: (tipo: TipoGuia, p: Punto) => Promise<Resultado<LugarGuia[]>>;
  bencineras: (p: Punto) => Promise<Resultado<Bencineras>>;
  trafico: (origen: Punto, destino: Punto) => Promise<Resultado<Trafico>>;
  /** Ubicación en vivo; opcional: sin ella, «Mi ubicación» se pide una vez. */
  seguir?: Seguir;
  /** Aviso de ubicación: tocar «Usar mi ubicación» aquí cuenta como verlo. */
  avisoUbicacion?: Aviso;
}

const REALES: DependenciasGuia = {
  ubicar: () => obtenerUbicacion(),
  lugares: (t, p) => pedirLugares(t, p),
  bencineras: (p) => pedirBencineras(p),
  trafico: (o, d) => pedirTrafico(o, d),
  seguir: seguirUbicacion,
  avisoUbicacion: avisoLocal("ubicacion"),
};

const PESTANAS = [
  { id: "lugares", texto: "Lugares" },
  { id: "bencinas", texto: "Bencinas" },
  { id: "trafico", texto: "Tráfico" },
  { id: "avisos", texto: "Avisos" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

type Origen = { tipo: "usuario"; punto: Punto } | { tipo: "comuna"; comuna: Comuna };
const puntoDe = (o: Origen): Punto => (o.tipo === "usuario" ? o.punto : CENTRO_COMUNA[o.comuna]);

const MENSAJE_FALLO: Record<FalloGuia, string> = {
  sin_red: "Sin conexión. Revisa tu internet.",
  servidor: "El servicio no respondió.",
};
const MOTIVO_UBICACION: Record<Exclude<Ubicacion, { ok: true }>["motivo"], string> = {
  denegada: "No tenemos permiso para usar tu ubicación. Elige una comuna.",
  no_disponible: "No pudimos obtener tu ubicación. Elige una comuna.",
  fuera_de_alcance: "Estás fuera de las comunas que cubrimos. Elige una comuna.",
};

type Fase<T> =
  | { tipo: "inactivo" }
  | { tipo: "cargando" }
  | { tipo: "error"; fallo: FalloGuia }
  | { tipo: "listo"; datos: T };

/** Carga asociada a una clave: cambia la clave → nueva carga. Sin setState síncrono en el efecto. */
function useCarga<T>(clave: string | null, cargar: () => Promise<Resultado<T>>) {
  const [hecho, setHecho] = useState<{ clave: string; r: Resultado<T> } | null>(null);
  const [intento, setIntento] = useState(0);
  const k = clave === null ? null : `${clave}#${intento}`;
  const ejecutar = useEffectEvent(cargar);
  useEffect(() => {
    if (k === null) return;
    let vigente = true;
    void ejecutar().then((r) => {
      if (vigente) setHecho({ clave: k, r });
    });
    return () => {
      vigente = false;
    };
  }, [k]);
  let fase: Fase<T>;
  if (k === null) fase = { tipo: "inactivo" };
  else if (hecho?.clave !== k) fase = { tipo: "cargando" };
  else
    fase = hecho.r.ok
      ? { tipo: "listo", datos: hecho.r.datos }
      : { tipo: "error", fallo: hecho.r.fallo };
  return [fase, () => setIntento((i) => i + 1)] as const;
}

/** Guía local (spec.md §4.3): lugares, bencinas, tráfico y avisos. */
export function PantallaGuia({ deps = REALES }: { deps?: DependenciasGuia }) {
  const [pestana, setPestana] = useState<Pestana>("lugares");
  const [origen, setOrigen] = useState<Origen>({ tipo: "comuna", comuna: "providencia" });
  const [ubicando, setUbicando] = useState(false);
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();

  // Con «Mi ubicación», las listas se actualizan al moverse más de 200 m.
  useSeguimiento(deps.seguir, origen.tipo === "usuario", (p) => {
    if (origen.tipo !== "usuario" || !dentroDelAlcance(p.lat, p.lng)) return;
    if (metrosEntre(p, origen.punto) > UMBRAL_NUEVA_BUSQUEDA_M)
      setOrigen({ tipo: "usuario", punto: { lat: p.lat, lng: p.lng } });
  });

  async function usarMiUbicacion() {
    (deps.avisoUbicacion ?? avisoVisto).marcar();
    setUbicando(true);
    setAvisoUbicacion(null);
    const u = await deps.ubicar();
    setUbicando(false);
    if (u.ok) setOrigen({ tipo: "usuario", punto: { lat: u.lat, lng: u.lng } });
    else setAvisoUbicacion(MOTIVO_UBICACION[u.motivo]);
  }

  // Patrón de pestañas WAI-ARIA: flechas, Inicio y Fin mueven el foco y activan la pestaña.
  function teclaPestana(e: KeyboardEvent, i: number) {
    const n = PESTANAS.length;
    const destino =
      e.key === "ArrowRight"
        ? (i + 1) % n
        : e.key === "ArrowLeft"
          ? (i - 1 + n) % n
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (destino === null) return;
    e.preventDefault();
    const p = PESTANAS[destino];
    if (p) setPestana(p.id);
    botones.current[destino]?.focus();
  }

  const punto = puntoDe(origen);
  const valorOrigen = origen.tipo === "usuario" ? "usuario" : origen.comuna;

  return (
    <main id="contenido" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
      <header>
        <h1 className="text-2xl font-bold">Guía local</h1>
        <p className="text-texto-suave">
          Lugares, bencinas, tiempos de viaje y avisos en {NOMBRE_ALCANCE}.
        </p>
      </header>

      {pestana !== "avisos" && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-semibold">
              {pestana === "trafico" ? "Desde" : "Buscar cerca de"}
            </span>
            <select
              value={valorOrigen}
              onChange={(e) => {
                const v = e.target.value;
                if (v !== "usuario") setOrigen({ tipo: "comuna", comuna: v as Comuna });
              }}
              className="min-h-toque rounded-md border border-texto-suave bg-fondo px-3"
            >
              {origen.tipo === "usuario" && <option value="usuario">Mi ubicación</option>}
              {COMUNAS_POR_NOMBRE.map((c) => (
                <option key={c} value={c}>
                  {etiquetaZona(c)}
                </option>
              ))}
            </select>
          </label>
          {origen.tipo !== "usuario" && (
            <button
              type="button"
              onClick={() => void usarMiUbicacion()}
              disabled={ubicando}
              className="min-h-toque self-start rounded-md border-2 border-primario px-4 font-semibold text-primario disabled:opacity-60"
            >
              {ubicando ? "Buscando tu ubicación…" : "Usar mi ubicación"}
            </button>
          )}
          {origen.tipo !== "usuario" && (
            <p className="text-sm text-texto-suave">{TEXTO_AVISO_UBICACION}</p>
          )}
          {avisoUbicacion && (
            <p role="status" className="text-texto-suave">
              {avisoUbicacion}
            </p>
          )}
        </div>
      )}

      <div role="tablist" aria-label="Secciones de la guía" className="grid grid-cols-4 gap-1">
        {PESTANAS.map((p, i) => {
          const activa = p.id === pestana;
          return (
            <button
              key={p.id}
              ref={(el) => {
                botones.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${p.id}`}
              aria-selected={activa}
              aria-controls={`${base}-panel-${p.id}`}
              tabIndex={activa ? 0 : -1}
              onClick={() => setPestana(p.id)}
              onKeyDown={(e) => teclaPestana(e, i)}
              className={`min-h-toque rounded-t-md border-b-4 px-1 font-semibold ${
                activa ? "border-primario text-primario" : "border-transparent text-texto"
              }`}
            >
              {p.texto}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${base}-panel-${pestana}`}
        aria-labelledby={`${base}-tab-${pestana}`}
        tabIndex={0}
        className="flex flex-col gap-3"
      >
        {pestana === "lugares" && <PanelLugares deps={deps} punto={punto} />}
        {pestana === "bencinas" && <PanelBencinas deps={deps} punto={punto} />}
        {pestana === "trafico" && <PanelTrafico deps={deps} origen={punto} />}
        {pestana === "avisos" && <PanelAvisos />}
      </div>
    </main>
  );
}

const claveDe = (p: Punto) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

function Cargando({ texto }: { texto: string }) {
  return <p role="status">{texto}</p>;
}

function ErrorCarga({
  fallo,
  que,
  onReintentar,
}: {
  fallo: FalloGuia;
  que: string;
  onReintentar: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-lg bg-superficie p-3">
      <p className="text-error">
        No pudimos cargar {que}. {MENSAJE_FALLO[fallo]}
      </p>
      <button
        type="button"
        onClick={onReintentar}
        className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
      >
        Reintentar
      </button>
    </div>
  );
}

function EnlaceExterno({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primario underline">
      {children}
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  );
}

function ListaLugares({ lugares }: { lugares: LugarGuia[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {lugares.map((l) => (
        <li key={`${l.nombre}-${l.lat}-${l.lng}`} className="rounded-lg bg-superficie p-3">
          <p className="font-semibold">{l.nombre}</p>
          <p className="text-texto-suave">
            {NOMBRE_COMUNA[l.comuna]}, {distancia(l.distancia_m)}
          </p>
          <p className="mt-1">
            <EnlaceExterno href={enlaceMapa(l)}>Ver {l.nombre} en el mapa</EnlaceExterno>
          </p>
        </li>
      ))}
    </ul>
  );
}

function PanelLugares({ deps, punto }: { deps: DependenciasGuia; punto: Punto }) {
  const [tipo, setTipo] = useState<TipoGuia>("parque");
  const [fase, reintentar] = useCarga(`${tipo}@${claveDe(punto)}`, () => deps.lugares(tipo, punto));
  const nombre = NOMBRE_TIPO[tipo].toLowerCase();
  return (
    <>
      <fieldset>
        <legend className="font-semibold">Tipo de lugar</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {TIPOS_GUIA.map((t) => (
            <label
              key={t}
              className="flex min-h-toque cursor-pointer items-center justify-center rounded-md border border-texto-suave px-1 text-center has-checked:border-primario has-checked:bg-primario has-checked:text-primario-texto has-focus-visible:outline-3 has-focus-visible:outline-foco"
            >
              <input
                type="radio"
                name="tipo-lugar"
                value={t}
                checked={tipo === t}
                onChange={() => setTipo(t)}
                className="sr-only"
              />
              {NOMBRE_TIPO[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <section aria-busy={fase.tipo === "cargando"} aria-label={NOMBRE_TIPO[tipo]}>
        {fase.tipo === "cargando" && <Cargando texto={`Buscando ${nombre}…`} />}
        {fase.tipo === "error" && (
          <ErrorCarga fallo={fase.fallo} que={`los ${nombre}`} onReintentar={reintentar} />
        )}
        {fase.tipo === "listo" &&
          (fase.datos.length === 0 ? (
            <p role="status" className="rounded-lg bg-superficie p-3">
              No encontramos {nombre} a menos de 1,5 km. Prueba con otra comuna.
            </p>
          ) : (
            <ListaLugares lugares={fase.datos} />
          ))}
      </section>
      <p className="text-sm text-texto-suave">
        Información turística general de OpenStreetMap. No indica accesibilidad: eso lo revisamos
        solo en los estacionamientos.
      </p>
    </>
  );
}

function PanelBencinas({ deps, punto }: { deps: DependenciasGuia; punto: Punto }) {
  const [fase, reintentar] = useCarga(`bencinas@${claveDe(punto)}`, () => deps.bencineras(punto));
  return (
    <section
      aria-busy={fase.tipo === "cargando"}
      aria-label="Bencineras cercanas"
      className="flex flex-col gap-3"
    >
      <p className="rounded-lg border-2 border-alerta p-3">
        Por ahora no mostramos precios. Para comparar precios por combustible, revisa{" "}
        <EnlaceExterno href="https://bencinaenlinea.cl">Bencina en Línea (CNE)</EnlaceExterno>.
      </p>
      {fase.tipo === "cargando" && <Cargando texto="Buscando bencineras…" />}
      {fase.tipo === "error" && (
        <ErrorCarga fallo={fase.fallo} que="las bencineras" onReintentar={reintentar} />
      )}
      {fase.tipo === "listo" &&
        (fase.datos.bencineras.length === 0 ? (
          <p role="status" className="rounded-lg bg-superficie p-3">
            No encontramos bencineras a menos de 3 km. Prueba con otra comuna.
          </p>
        ) : (
          <>
            <h2 className="font-semibold">Más cercanas primero</h2>
            <ListaLugares lugares={fase.datos.bencineras} />
          </>
        ))}
      <p className="text-sm text-texto-suave">Ubicación de las bencineras: OpenStreetMap.</p>
    </section>
  );
}

function PanelTrafico({ deps, origen }: { deps: DependenciasGuia; origen: Punto }) {
  const [destino, setDestino] = useState<Comuna>("santiago");
  const [pedido, setPedido] = useState<{ destino: Comuna; origen: Punto; n: number } | null>(null);
  const [fase, reintentar] = useCarga(
    pedido && `${claveDe(pedido.origen)}>${pedido.destino}#${pedido.n}`,
    () =>
      pedido
        ? deps.trafico(pedido.origen, CENTRO_COMUNA[pedido.destino])
        : Promise.resolve({ ok: false as const, fallo: "servidor" as const }),
  );
  return (
    <form
      aria-label="Tiempo de viaje"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setPedido((p) => ({ destino, origen, n: (p?.n ?? 0) + 1 }));
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-semibold">Hasta</span>
        <select
          value={destino}
          onChange={(e) => setDestino(e.target.value as Comuna)}
          className="min-h-toque rounded-md border border-texto-suave bg-fondo px-3"
        >
          {COMUNAS_POR_NOMBRE.map((c) => (
            <option key={c} value={c}>
              {etiquetaZona(c)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={fase.tipo === "cargando"}
        className="min-h-toque self-start rounded-md bg-primario px-4 font-semibold text-primario-texto disabled:opacity-60"
      >
        Calcular tiempo de viaje
      </button>
      <section aria-live="polite" aria-busy={fase.tipo === "cargando"} aria-label="Resultado">
        {fase.tipo === "inactivo" && (
          <p className="text-texto-suave">Elige un destino y toca «Calcular tiempo de viaje».</p>
        )}
        {fase.tipo === "cargando" && <Cargando texto="Calculando la ruta…" />}
        {fase.tipo === "error" && (
          <ErrorCarga fallo={fase.fallo} que="la ruta" onReintentar={reintentar} />
        )}
        {fase.tipo === "listo" && (
          <div className="flex flex-col gap-2 rounded-lg bg-superficie p-3">
            <p className="text-lg font-semibold">
              {fase.datos.duracion_sin_trafico_min} min en auto, sin tráfico
            </p>
            <p>{fase.datos.resumen}</p>
            <a
              href={fase.datos.enlace_waze}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-toque items-center self-start rounded-md bg-primario px-4 font-semibold text-primario-texto"
            >
              Ver tráfico real en Waze
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        )}
      </section>
    </form>
  );
}

function PanelAvisos() {
  return (
    <section aria-labelledby="titulo-avisos" className="flex flex-col gap-3">
      <h2 id="titulo-avisos" className="font-semibold">
        Fuentes oficiales
      </h2>
      <p className="text-texto-suave">
        Para eventos, cortes de calles, restricción vehicular y seguridad, consulta directamente a
        quienes los publican. Revisa siempre la fecha de cada aviso.
      </p>
      <ul className="flex flex-col gap-2">
        {AVISOS.map((a) => (
          <li key={a.url} className="rounded-lg bg-superficie p-3">
            <p className="font-semibold">
              <EnlaceExterno href={a.url}>{a.titulo}</EnlaceExterno>
            </p>
            <p>{a.detalle}</p>
            <p className="text-sm text-texto-suave">Fuente: {a.fuente}</p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-texto-suave">
        RutaAccesible no clasifica barrios ni guarda estos avisos: solo te lleva a la fuente.
      </p>
    </section>
  );
}
