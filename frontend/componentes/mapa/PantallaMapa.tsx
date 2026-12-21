"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CENTRO_COMUNA,
  COMUNAS,
  COMUNAS_POR_NOMBRE,
  dentroDelAlcance,
  etiquetaZona,
  NOMBRE_ALCANCE,
  NOMBRE_COMUNA,
  RADIO_INICIAL,
  RADIOS,
  TEXTO_FUERA_DE_ALCANCE,
  type Comuna,
  type Radio,
} from "@/lib/alcance";
import { guardarUltimo, leerUltimo } from "@/lib/cache";
import { fechaHora } from "@/lib/formato";
import {
  cargarMetro,
  COLOR_LINEA,
  masCercanas,
  metrosEntre,
  textoLineas,
  type EstacionMetro,
  type ResultadoMetro,
} from "@/lib/metro";
import {
  buscarPlazas,
  type Consulta,
  type FalloBusqueda,
  type RespuestaBusqueda,
} from "@/lib/plazas";
import {
  obtenerUbicacion,
  seguirUbicacion,
  UMBRAL_NUEVA_BUSQUEDA_M,
  type Seguir,
  type Ubicacion,
} from "@/lib/ubicacion";
import { avisoLocal, avisoVisto, TEXTO_AVISO_UBICACION, type Aviso } from "@/lib/avisos";
import { useSeguimiento } from "@/lib/useSeguimiento";
import { EsqueletoLista, ListaPlazas } from "./ListaPlazas";
import { Mapa } from "./Mapa";

type Punto = { lat: number; lng: number };
/** Desde dónde se busca: la ubicación del usuario o un lugar conocido de una comuna. */
type Origen = { tipo: "usuario"; punto: Punto } | { tipo: "comuna"; comuna: Comuna; punto: Punto };

type FaseMetro =
  | { tipo: "apagado" }
  | { tipo: "cargando" }
  | { tipo: "listo"; estaciones: EstacionMetro[] }
  | { tipo: "error" };

type Fase =
  | { tipo: "ubicando" }
  | { tipo: "sin_gps"; motivo: MotivoSinGps }
  | { tipo: "cargando"; previa: RespuestaBusqueda | null }
  | { tipo: "listo"; datos: RespuestaBusqueda; guardadoEl: string | null }
  | { tipo: "error"; fallo: FalloBusqueda };

export interface DependenciasMapa {
  ubicar: () => Promise<Ubicacion>;
  buscar: (c: Consulta) => ReturnType<typeof buscarPlazas>;
  guardar: typeof guardarUltimo;
  leer: typeof leerUltimo;
  /** Red de Metro (GET /api/metro); opcional para no romper dobles de prueba antiguos. */
  metro?: () => Promise<ResultadoMetro>;
  /** Ubicación en vivo (watchPosition); opcional: sin ella, la ubicación se pide una vez. */
  seguir?: Seguir;
  /** Aviso previo al permiso de ubicación; sin él (dobles de prueba) se da por visto. */
  avisoUbicacion?: Aviso;
}

const REALES: DependenciasMapa = {
  ubicar: () => obtenerUbicacion(),
  buscar: (c) => buscarPlazas(c),
  guardar: guardarUltimo,
  leer: leerUltimo,
  metro: cargarMetro,
  seguir: seguirUbicacion,
  avisoUbicacion: avisoLocal("ubicacion"),
};

/** «aviso»: aún no se explica para qué se usa la ubicación; el permiso se pide al tocar el botón. */
type MotivoSinGps = Exclude<Ubicacion, { ok: true }>["motivo"] | "aviso";

const MOTIVO_SIN_GPS: Record<MotivoSinGps, string> = {
  aviso: "Busquemos estacionamientos cerca de ti",
  denegada: "No tenemos permiso para usar tu ubicación.",
  no_disponible: "No pudimos obtener tu ubicación.",
  fuera_de_alcance: "Estás fuera de las comunas que cubrimos por ahora.",
};

/** Qué puede hacer la persona según por qué no hubo ubicación. */
const AYUDA_SIN_GPS: Record<MotivoSinGps, string> = {
  aviso: TEXTO_AVISO_UBICACION,
  denegada:
    "Para permitirla en Chrome, toca el ícono junto a la dirección, luego Permisos → Ubicación → Permitir. En iPhone: Ajustes → Privacidad → Localización. Después toca «Usar mi ubicación».",
  no_disponible:
    "Revisa que la ubicación del teléfono esté activada; al aire libre el GPS responde más rápido.",
  fuera_de_alcance: `Cubrimos ${NOMBRE_ALCANCE}. Cuando estés en una de ellas, toca «Usar mi ubicación». Mientras, puedes buscar desde un lugar conocido de cada comuna.`,
};

const TEXTO_FALLO: Record<FalloBusqueda, string> = {
  sin_red: "Sin conexión y sin un catálogo guardado. Revisa tu conexión e inténtalo de nuevo.",
  fuera_de_alcance: TEXTO_FUERA_DE_ALCANCE,
  demasiadas_solicitudes:
    "Hiciste muchas consultas seguidas. Espera un minuto e inténtalo de nuevo.",
  servidor: "No pudimos cargar los estacionamientos. Inténtalo de nuevo en un momento.",
};

const SIN_ESTACIONES: EstacionMetro[] = [];

const metros = (r: number) => (r < 1_000 ? `${r} m` : `${r / 1_000} km`);

export function PantallaMapa({ deps = REALES }: { deps?: DependenciasMapa }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>({ tipo: "ubicando" });
  const [origen, setOrigen] = useState<Origen | null>(null);
  const [usuario, setUsuario] = useState<Punto | null>(null);
  const [precision, setPrecision] = useState<number | null>(null);
  const [radio, setRadio] = useState<Radio>(RADIO_INICIAL);
  const [comuna, setComuna] = useState<Comuna | "">("");
  const pedido = useRef(0);
  // Reintento de ubicación pedido con el botón «Usar mi ubicación».
  const [ubicando, setUbicando] = useState(false);
  const [sinUbicacion, setSinUbicacion] = useState<MotivoSinGps | null>(null);
  const [metro, setMetro] = useState<FaseMetro>({ tipo: "apagado" });
  // Incluir estacionamientos de uso público (no verificados). La búsqueda lee la referencia.
  const [conPublicos, setConPublicos] = useState(true);
  const publicos = useRef(true);

  const cargarRed = async () => {
    setMetro({ tipo: "cargando" });
    const r = await (deps.metro ?? cargarMetro)();
    setMetro(r.ok ? { tipo: "listo", estaciones: r.estaciones } : { tipo: "error" });
  };
  const alternarMetro = () => {
    if (metro.tipo === "apagado") void cargarRed();
    else setMetro({ tipo: "apagado" });
  };

  const buscar = useCallback(
    async (o: Origen, r: Radio, c: Comuna | "") => {
      const n = ++pedido.current;
      setFase((f) => ({
        tipo: "cargando",
        previa: f.tipo === "listo" ? f.datos : f.tipo === "cargando" ? f.previa : null,
      }));
      const consulta: Consulta = {
        ...o.punto,
        radio: r,
        comuna: c || undefined,
        publicos: publicos.current,
      };
      const res = await deps.buscar(consulta);
      if (n !== pedido.current) return; // llegó una búsqueda más nueva
      if (res.ok) {
        setFase({ tipo: "listo", datos: res.datos, guardadoEl: null });
        void deps.guardar({ consulta, respuesta: res.datos, guardadoEn: new Date().toISOString() });
        return;
      }
      if (res.fallo === "sin_red") {
        const g = await deps.leer();
        if (n !== pedido.current) return;
        if (g) {
          setFase({ tipo: "listo", datos: g.respuesta, guardadoEl: g.guardadoEn });
          return;
        }
      }
      setFase({ tipo: "error", fallo: res.fallo });
    },
    [deps],
  );

  useEffect(() => {
    let vigente = true;
    // Primera visita: se explica el uso de la ubicación antes de que el navegador pida el permiso.
    const pedido: Promise<Ubicacion | null> = (deps.avisoUbicacion ?? avisoVisto).visto()
      ? deps.ubicar()
      : Promise.resolve(null);
    void pedido.then((u) => {
      if (!vigente) return;
      if (u === null) {
        setFase({ tipo: "sin_gps", motivo: "aviso" });
      } else if (u.ok) {
        const o: Origen = { tipo: "usuario", punto: { lat: u.lat, lng: u.lng } };
        setUsuario(o.punto);
        setOrigen(o);
        void buscar(o, RADIO_INICIAL, "");
      } else {
        setFase({ tipo: "sin_gps", motivo: u.motivo });
      }
    });
    return () => {
      vigente = false;
    };
  }, [deps, buscar]);

  // Ubicación en vivo: mueve el punto azul y recalcula distancias en el teléfono con la
  // ubicación exacta; al servidor solo se vuelve a preguntar (redondeado) tras moverse 200 m.
  useSeguimiento(deps.seguir, usuario !== null, (p) => {
    const punto = { lat: p.lat, lng: p.lng };
    setUsuario(punto);
    setPrecision(p.precision_m);
    if (
      origen?.tipo === "usuario" &&
      fase.tipo !== "cargando" &&
      dentroDelAlcance(p.lat, p.lng) &&
      metrosEntre(punto, origen.punto) > UMBRAL_NUEVA_BUSQUEDA_M
    ) {
      const o: Origen = { tipo: "usuario", punto };
      setOrigen(o);
      void buscar(o, radio, comuna);
    }
  });

  /** Vuelve a pedir la ubicación (p. ej., tras dar el permiso) y busca desde ella. */
  const usarMiUbicacion = async () => {
    (deps.avisoUbicacion ?? avisoVisto).marcar();
    setUbicando(true);
    setSinUbicacion(null);
    const u = await deps.ubicar();
    setUbicando(false);
    if (!u.ok) {
      if (origen) setSinUbicacion(u.motivo);
      else setFase({ tipo: "sin_gps", motivo: u.motivo });
      return;
    }
    const o: Origen = { tipo: "usuario", punto: { lat: u.lat, lng: u.lng } };
    setUsuario(o.punto);
    setOrigen(o);
    void buscar(o, radio, comuna);
  };
  const botonUbicacion = (
    <button
      type="button"
      onClick={() => void usarMiUbicacion()}
      disabled={ubicando}
      aria-busy={ubicando}
      className="min-h-toque w-full rounded-md border-2 border-primario bg-fondo px-3 font-semibold text-primario disabled:opacity-60"
    >
      {ubicando ? "Buscando tu ubicación…" : "Usar mi ubicación"}
    </button>
  );

  const elegirZona = (valor: string) => {
    const o: Origen | null =
      valor === "usuario" && usuario
        ? { tipo: "usuario", punto: usuario }
        : COMUNAS.includes(valor as Comuna)
          ? { tipo: "comuna", comuna: valor as Comuna, punto: CENTRO_COMUNA[valor as Comuna] }
          : null;
    if (!o) return;
    setOrigen(o);
    void buscar(o, radio, comuna);
  };
  const cambiarRadio = (r: Radio) => {
    setRadio(r);
    if (origen) void buscar(origen, r, comuna);
  };
  const alternarPublicos = (v: boolean) => {
    publicos.current = v;
    setConPublicos(v);
    if (origen) void buscar(origen, radio, comuna);
  };
  const cambiarComuna = (c: Comuna | "") => {
    setComuna(c);
    if (origen) void buscar(origen, radio, c);
  };
  const onElegir = useCallback((id: string) => router.push(`/estacionamiento/${id}`), [router]);

  const datos = fase.tipo === "listo" ? fase.datos : fase.tipo === "cargando" ? fase.previa : null;
  // Buscando desde la ubicación del usuario, la lista usa la distancia exacta y se reordena.
  const enVivo = origen?.tipo === "usuario" && usuario !== null;
  const lista = useMemo(() => {
    const e = datos?.estacionamientos ?? [];
    if (!enVivo || !usuario) return e;
    return e
      .map((p) => ({ ...p, distancia_m: Math.round(metrosEntre(usuario, p)) }))
      .sort((a, b) => a.distancia_m - b.distancia_m);
  }, [datos, enVivo, usuario]);
  const cargando = fase.tipo === "cargando" || fase.tipo === "ubicando";
  // Vacío: spec §4.1 pide "Ampliar a 1 km"; desde 1 km se ofrece el máximo.
  const ampliarA: Radio | null = radio < 1_000 ? 1_000 : radio < 3_000 ? 3_000 : null;
  const valorZona = origen?.tipo === "comuna" ? origen.comuna : origen ? "usuario" : "";

  return (
    <main id="contenido" className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
      <header>
        <h1 className="text-2xl font-bold">Estacionamientos reservados cerca</h1>
        <p className="text-texto-suave">
          Estacionamientos para personas con discapacidad y su estado estimado.
        </p>
      </header>

      {fase.tipo === "sin_gps" && !origen && (
        <section aria-labelledby="titulo-sin-gps" className="rounded-lg bg-superficie p-4">
          <Image
            src="/imagenes/silla-ruedas.webp"
            alt=""
            width={800}
            height={450}
            unoptimized
            priority
            className="mb-3 h-auto w-full rounded-md"
          />
          <h2 id="titulo-sin-gps" className="text-lg font-semibold">
            {MOTIVO_SIN_GPS[fase.motivo]}
          </h2>
          <p className="mt-1">
            {AYUDA_SIN_GPS[fase.motivo]}
            {fase.motivo === "aviso" && (
              <>
                {" "}
                <Link href="/privacidad" className="text-primario underline">
                  Más sobre privacidad
                </Link>
              </>
            )}
          </p>
          <div className="mt-3">{botonUbicacion}</div>
          <label className="mt-3 flex flex-col gap-1">
            <span>O elige una comuna para buscar estacionamientos:</span>
            <select
              value=""
              onChange={(e) => elegirZona(e.target.value)}
              className="min-h-toque rounded-md border border-texto-suave bg-fondo px-3"
            >
              <option value="" disabled>
                Elige una comuna
              </option>
              {COMUNAS_POR_NOMBRE.map((c) => (
                <option key={c} value={c}>
                  {etiquetaZona(c)}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}

      {origen && (
        <form
          aria-label="Filtros de búsqueda"
          className="flex flex-col gap-3"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Buscar cerca de</span>
            <select
              value={valorZona}
              onChange={(e) => elegirZona(e.target.value)}
              className="min-h-toque rounded-md border border-texto-suave bg-fondo px-3"
            >
              {usuario && <option value="usuario">Mi ubicación</option>}
              {COMUNAS_POR_NOMBRE.map((c) => (
                <option key={c} value={c}>
                  {etiquetaZona(c)}
                </option>
              ))}
            </select>
          </label>
          {origen.tipo === "comuna" && botonUbicacion}
          {sinUbicacion && (
            <p role="alert" className="rounded-md bg-superficie p-3">
              <strong>{MOTIVO_SIN_GPS[sinUbicacion]}</strong> {AYUDA_SIN_GPS[sinUbicacion]}
            </p>
          )}
          <fieldset>
            <legend className="font-semibold">Radio</legend>
            <div className="mt-1 grid grid-cols-4 gap-2">
              {RADIOS.map((r) => (
                <label
                  key={r}
                  className="flex min-h-toque cursor-pointer items-center justify-center rounded-md border border-texto-suave has-checked:border-primario has-checked:bg-primario has-checked:text-primario-texto has-focus-visible:outline-3 has-focus-visible:outline-foco"
                >
                  <input
                    type="radio"
                    name="radio"
                    value={r}
                    checked={radio === r}
                    onChange={() => cambiarRadio(r)}
                    className="sr-only"
                  />
                  {metros(r)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Comuna</span>
            <select
              value={comuna}
              onChange={(e) => cambiarComuna(e.target.value as Comuna | "")}
              className="min-h-toque rounded-md border border-texto-suave bg-fondo px-3"
            >
              <option value="">Todas las comunas</option>
              {COMUNAS_POR_NOMBRE.map((c) => (
                <option key={c} value={c}>
                  {NOMBRE_COMUNA[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-toque cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={conPublicos}
              onChange={(e) => alternarPublicos(e.target.checked)}
              className="mt-1 size-5 accent-primario"
            />
            <span>
              <span className="font-semibold">Incluir estacionamientos de uso público</span>
              <span className="block text-sm text-texto-suave">
                Malls, clínicas y edificios: por norma deben tener cupos reservados, pero aún no
                están verificados.
              </span>
            </span>
          </label>
        </form>
      )}

      {fase.tipo === "listo" && fase.guardadoEl && (
        <p role="status" className="rounded-md border-2 border-alerta p-3">
          Sin conexión. Mostrando catálogo guardado del {fechaHora(fase.guardadoEl)}; los estados
          pueden haber cambiado.
        </p>
      )}

      <button
        type="button"
        aria-pressed={metro.tipo !== "apagado"}
        onClick={alternarMetro}
        className="min-h-toque self-start rounded-md border border-primario px-4 font-semibold text-primario"
      >
        {metro.tipo === "apagado" ? "Mostrar Metro" : "Ocultar Metro"}
      </button>

      {(origen || fase.tipo === "ubicando") && (
        <Mapa
          metro={metro.tipo === "listo" ? metro.estaciones : SIN_ESTACIONES}
          centro={origen?.punto ?? CENTRO_COMUNA.providencia}
          usuario={usuario}
          precision={precision}
          plazas={datos?.estacionamientos ?? []}
          cargando={cargando}
          onElegir={onElegir}
        />
      )}

      {metro.tipo !== "apagado" && (
        <MetroCerca fase={metro} origen={origen?.punto ?? null} onReintentar={cargarRed} />
      )}

      <section aria-labelledby="titulo-lista" aria-busy={cargando}>
        <h2 id="titulo-lista" className="sr-only">
          Lista de estacionamientos
        </h2>
        <p role="status" className="mb-2 font-semibold">
          {fase.tipo === "ubicando"
            ? "Buscando tu ubicación…"
            : fase.tipo === "cargando"
              ? "Cargando estacionamientos…"
              : fase.tipo === "listo"
                ? fase.datos.total === 0
                  ? "No hay estacionamientos registrados en este radio."
                  : `${fase.datos.total} ${fase.datos.total === 1 ? "estacionamiento" : "estacionamientos"} a menos de ${metros(fase.datos.radio_m)}.`
                : ""}
        </p>

        {cargando && !datos && <EsqueletoLista />}
        {datos && datos.total > 0 && <ListaPlazas plazas={lista} />}

        {fase.tipo === "listo" && fase.datos.total === 0 && (
          <Image
            src="/imagenes/mapa-vacio.webp"
            alt=""
            width={360}
            height={360}
            unoptimized
            className="mx-auto mb-2 h-32 w-32"
          />
        )}
        {fase.tipo === "listo" && fase.datos.total === 0 && ampliarA && (
          <button
            type="button"
            onClick={() => cambiarRadio(ampliarA)}
            className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
          >
            Ampliar a {metros(ampliarA)}
          </button>
        )}

        {fase.tipo === "error" && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-error">{TEXTO_FALLO[fase.fallo]}</p>
            {origen && (
              <button
                type="button"
                onClick={() => void buscar(origen, radio, comuna)}
                className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
              >
                Reintentar
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

/** Alternativa accesible a la capa del mapa: las 3 estaciones más cercanas, en texto. */
function MetroCerca({
  fase,
  origen,
  onReintentar,
}: {
  fase: Exclude<FaseMetro, { tipo: "apagado" }>;
  origen: Punto | null;
  onReintentar: () => void;
}) {
  const cercanas = fase.tipo === "listo" && origen ? masCercanas(fase.estaciones, origen) : [];
  return (
    <section
      aria-labelledby="titulo-metro"
      aria-busy={fase.tipo === "cargando"}
      className="rounded-lg bg-superficie p-3"
    >
      <h2 id="titulo-metro" className="font-semibold">
        Metro cerca
      </h2>
      {fase.tipo === "cargando" && <p role="status">Cargando estaciones de Metro…</p>}
      {fase.tipo === "error" && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-error">No pudimos cargar las estaciones de Metro.</p>
          <button
            type="button"
            onClick={onReintentar}
            className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
          >
            Reintentar
          </button>
        </div>
      )}
      {fase.tipo === "listo" &&
        (cercanas.length === 0 ? (
          <p role="status">No hay estaciones de Metro a menos de 3 km de este punto.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {cercanas.map((e) => (
              <li key={e.nombre} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{e.nombre}</span>
                <span className="sr-only">: {textoLineas(e.lineas)},</span>
                <span aria-hidden="true" className="flex gap-1">
                  {e.lineas.map((l) => (
                    <span
                      key={l}
                      className="rounded px-1.5 text-sm font-bold"
                      style={{ background: COLOR_LINEA[l].fondo, color: COLOR_LINEA[l].texto }}
                    >
                      {l}
                    </span>
                  ))}
                </span>
                <span className="text-texto-suave">a {metros(e.distancia_m)}</span>
              </li>
            ))}
          </ul>
        ))}
      {fase.tipo === "listo" && (
        <p className="mt-2 text-sm text-texto-suave">
          Ubicación de las estaciones: OpenStreetMap. Para ascensores y accesibilidad de cada
          estación, revisa{" "}
          <a
            href="https://www.metro.cl"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primario underline"
          >
            metro.cl
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
          .
        </p>
      )}
    </section>
  );
}
