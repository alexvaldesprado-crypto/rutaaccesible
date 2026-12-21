"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  decidirPropuesta,
  enviarMensaje,
  idSesionChat,
  NOMBRE_ESTADO,
  textoTool,
  type Cita,
  type EventoChat,
  type FalloChat,
  type FalloConfirmacion,
} from "@/lib/chat";
import { obtenerToken } from "@/lib/sesion";
import { dentroDelAlcance } from "@/lib/alcance";
import { obtenerUbicacion, seguirUbicacion, type Seguir, type Ubicacion } from "@/lib/ubicacion";
import { useSeguimiento } from "@/lib/useSeguimiento";
import {
  avisoLocal,
  avisoVisto,
  TEXTO_AVISO_CHAT,
  TEXTO_AVISO_VOZ,
  type Aviso,
} from "@/lib/avisos";
import { constructorDictado, dictar, hayLectura, leerEnVoz, type FalloDictado } from "@/lib/voz";

export interface DependenciasAsistente {
  enviar: typeof enviarMensaje;
  decidir: typeof decidirPropuesta;
  token: () => Promise<string | null>;
  sesionId: () => string;
  ubicar: () => Promise<Ubicacion>;
  /** Ubicación en vivo: cada pregunta usa la última (redondeada al enviarla). */
  seguir?: Seguir;
  dictado: () => ReturnType<typeof constructorDictado>;
  lectura: () => boolean;
  leer: (texto: string, alTerminar: () => void) => () => void;
  /** Avisos de privacidad (una vez); sin ellos (dobles de prueba) se dan por vistos. */
  avisoUbicacion?: Aviso;
  avisoVoz?: Aviso;
}

const REALES: DependenciasAsistente = {
  enviar: enviarMensaje,
  decidir: decidirPropuesta,
  token: obtenerToken,
  sesionId: () => idSesionChat(),
  ubicar: () => obtenerUbicacion(),
  seguir: seguirUbicacion,
  dictado: () => constructorDictado(),
  lectura: () => hayLectura(),
  leer: (t, fin) => leerEnVoz(t, fin),
  avisoUbicacion: avisoLocal("ubicacion"),
  avisoVoz: avisoLocal("voz"),
};

export const SUGERENCIAS = [
  "¿Hay estacionamientos reservados cerca?",
  "¿Cuál es la multa por usar un estacionamiento reservado sin credencial?",
  "Recomiéndame un parque para pasear cerca",
] as const;

type Propuesta = {
  token: string;
  direccion: string | null;
  estado: string;
  fase: "pendiente" | "enviando" | "confirmada" | "cancelada" | "error";
  fallo?: FalloConfirmacion;
};

type Respuesta = {
  id: number;
  rol: "asistente";
  texto: string;
  tools: string[];
  estado: "escribiendo" | "revisando" | "listo" | "error";
  citas: Cita[];
  propuesta?: Propuesta;
  reemplazada?: boolean;
  error?: { mensaje: string; caido: boolean; reintentar: string };
};
type Mensaje = { id: number; rol: "persona"; texto: string } | Respuesta;

const FALLO_CHAT: Record<FalloChat, string> = {
  sin_red: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.",
  demasiadas_solicitudes:
    "Enviaste muchos mensajes seguidos. Espera un momento e inténtalo de nuevo.",
  no_autenticado: "Tu sesión venció. Recarga la página e inténtalo de nuevo.",
  parametros_invalidos: "No pudimos leer tu mensaje. Escríbelo de nuevo (máximo 1.000 caracteres).",
  servidor: "El asistente no está disponible en este momento.",
};

const FALLO_CONFIRMACION: Record<FalloConfirmacion, string> = {
  vencida: "La propuesta venció o ya se usó. Pide el reporte de nuevo.",
  no_autenticado: "Necesitas una sesión para reportar. Recarga la página e inténtalo de nuevo.",
  prohibido: "Esa propuesta no corresponde a esta conversación.",
  demasiadas_solicitudes: "Llegaste al máximo de reportes por hora. Gracias por ayudar.",
  sin_red: "No pudimos conectarnos. Inténtalo de nuevo.",
  servidor: "No pudimos guardar tu reporte. Inténtalo de nuevo en un momento.",
};

/** El soporte de voz no cambia durante la visita: no hay a qué suscribirse. */
const sinSuscripcion = () => () => undefined;

/** Códigos con los que el asistente no puede responder: se ofrece el mapa como alternativa. */
const CAIDO = new Set(["no_configurado", "servicio_no_disponible", "sin_respuesta", "servidor"]);

export function PantallaAsistente({ deps = REALES }: { deps?: DependenciasAsistente }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [borrador, setBorrador] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const [ubicacion, setUbicacion] = useState<{ lat: number; lng: number } | null>(null);
  const [dictando, setDictando] = useState(false);
  const [avisoDictado, setAvisoDictado] = useState("");
  const [avisoVozAbierto, setAvisoVozAbierto] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  const [leyendo, setLeyendo] = useState<number | null>(null);
  // Soporte de voz del navegador: false en el servidor, real en el cliente (sin desajuste al hidratar).
  const soporte = {
    dictado: useSyncExternalStore(
      sinSuscripcion,
      () => deps.dictado() !== null,
      () => false,
    ),
    lectura: useSyncExternalStore(
      sinSuscripcion,
      () => deps.lectura(),
      () => false,
    ),
  };
  const siguienteId = useRef(1);
  const sesion = useRef<string | null>(null);
  const abortar = useRef<AbortController | null>(null);
  const detenerDictado = useRef<(() => void) | null>(null);
  const detenerLectura = useRef<(() => void) | null>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const final = useRef<HTMLDivElement>(null);

  // Ubicación aproximada una vez, sin bloquear: sin ella el asistente pregunta la comuna.
  // Si la persona aún no vio el aviso de ubicación, no se pide: lo hace con el botón.
  useEffect(() => {
    sesion.current = deps.sesionId();
    let vivo = true;
    if ((deps.avisoUbicacion ?? avisoVisto).visto())
      void deps.ubicar().then((u) => {
        if (vivo && u.ok) setUbicacion({ lat: u.lat, lng: u.lng });
      });
    return () => {
      vivo = false;
      abortar.current?.abort();
      detenerDictado.current?.();
      detenerLectura.current?.();
    };
  }, [deps]);

  useSeguimiento(deps.seguir, ubicacion !== null, (p) => {
    if (dentroDelAlcance(p.lat, p.lng)) setUbicacion({ lat: p.lat, lng: p.lng });
  });

  useEffect(() => {
    final.current?.scrollIntoView?.({ block: "end" });
  }, [mensajes]);

  const actualizar = useCallback((id: number, cambio: (r: Respuesta) => Respuesta) => {
    setMensajes((ms) => ms.map((m) => (m.id === id && m.rol === "asistente" ? cambio(m) : m)));
  }, []);

  const preguntar = useCallback(
    async (texto: string) => {
      const limpio = texto.trim();
      if (!limpio || enviando || !sesion.current) return;
      const idPersona = siguienteId.current++;
      const id = siguienteId.current++;
      setMensajes((ms) => [
        ...ms,
        { id: idPersona, rol: "persona", texto: limpio },
        { id, rol: "asistente", texto: "", tools: [], estado: "escribiendo", citas: [] },
      ]);
      setBorrador("");
      setEnviando(true);
      setAnuncio("Escribiendo…");
      const control = new AbortController();
      abortar.current = control;

      let textoFinal = "";
      let error: Respuesta["error"];
      const alEvento = (e: EventoChat) => {
        switch (e.tipo) {
          case "token":
            textoFinal += e.texto;
            actualizar(id, (r) => ({ ...r, texto: r.texto + e.texto }));
            break;
          case "tool":
            actualizar(id, (r) => ({
              ...r,
              tools: [...r.tools, textoTool(e.nombre, e.parametros_resumen)],
            }));
            break;
          case "confirmacion":
            actualizar(id, (r) => ({
              ...r,
              propuesta: {
                token: e.token,
                direccion: e.direccion,
                estado: e.estado,
                fase: "pendiente",
              },
            }));
            break;
          case "evaluacion":
            if (e.aprobado === false) {
              setAnuncio("Revisando la respuesta…");
              actualizar(id, (r) => ({ ...r, estado: "revisando" }));
            }
            break;
          case "reemplazo":
            textoFinal = e.texto;
            actualizar(id, (r) => ({ ...r, texto: e.texto, reemplazada: true, estado: "listo" }));
            break;
          case "fin":
            actualizar(id, (r) => ({ ...r, estado: "listo", citas: e.citas }));
            break;
          case "error":
            error = { mensaje: e.mensaje, caido: CAIDO.has(e.codigo), reintentar: limpio };
            break;
        }
      };

      const r = await deps.enviar(
        {
          sesionId: sesion.current,
          mensaje: limpio,
          ubicacion: ubicacion ?? undefined,
          token: await deps.token(),
        },
        alEvento,
        { signal: control.signal },
      );
      if (control.signal.aborted) return;
      if (r.ok === false) {
        error = { mensaje: FALLO_CHAT[r.fallo], caido: r.fallo === "servidor", reintentar: limpio };
      }
      if (error) {
        const e = error;
        actualizar(id, (m) => ({ ...m, estado: "error", error: e }));
        setAnuncio(e.mensaje);
      } else {
        // Lector de pantalla: la respuesta se anuncia completa al terminar, no token por token.
        setAnuncio(`Respuesta del asistente: ${textoFinal.trim()}`);
      }
      setEnviando(false);
      entrada.current?.focus();
    },
    [actualizar, deps, enviando, ubicacion],
  );

  const decidir = async (id: number, p: Propuesta, decision: "confirmar" | "cancelar") => {
    if (!sesion.current) return;
    actualizar(id, (r) => ({ ...r, propuesta: { ...p, fase: "enviando" } }));
    const r = await deps.decidir({
      sesionId: sesion.current,
      token: p.token,
      decision,
      jwt: await deps.token(),
    });
    const nueva: Propuesta =
      r.ok === false
        ? { ...p, fase: "error", fallo: r.fallo }
        : { ...p, fase: decision === "confirmar" ? "confirmada" : "cancelada" };
    actualizar(id, (m) => ({ ...m, propuesta: nueva }));
    setAnuncio(
      nueva.fase === "confirmada"
        ? "Reporte guardado. Gracias por ayudar."
        : nueva.fase === "cancelada"
          ? "Reporte cancelado."
          : FALLO_CONFIRMACION[nueva.fallo ?? "servidor"],
    );
  };

  const usarMiUbicacion = async () => {
    (deps.avisoUbicacion ?? avisoVisto).marcar();
    setUbicando(true);
    const u = await deps.ubicar();
    setUbicando(false);
    if (u.ok) setUbicacion({ lat: u.lat, lng: u.lng });
    else setAnuncio("No pudimos usar tu ubicación. Dinos la comuna o un lugar de referencia.");
  };

  const alternarDictado = () => {
    if (dictando) {
      detenerDictado.current?.();
      return;
    }
    // Primer dictado: se avisa antes que el audio puede ir al proveedor del navegador.
    if (!(deps.avisoVoz ?? avisoVisto).visto()) {
      setAvisoVozAbierto(true);
      return;
    }
    empezarDictado();
  };

  const responderAvisoVoz = (dictar: boolean) => {
    setAvisoVozAbierto(false);
    if (!dictar) {
      entrada.current?.focus();
      return;
    }
    (deps.avisoVoz ?? avisoVisto).marcar();
    empezarDictado();
  };

  const empezarDictado = () => {
    const Constructor = deps.dictado();
    if (!Constructor) return;
    setAvisoDictado("");
    setDictando(true);
    const MOTIVO: Record<FalloDictado, string> = {
      permiso: "No tenemos permiso para usar el micrófono. Puedes escribir tu pregunta.",
      sin_voz: "No escuchamos nada. Inténtalo de nuevo.",
      otro: "No pudimos usar el dictado. Puedes escribir tu pregunta.",
    };
    detenerDictado.current = dictar(Constructor, {
      alTexto: (t) => setBorrador(t),
      alFallo: (f) => setAvisoDictado(MOTIVO[f]),
      alTerminar: () => {
        setDictando(false);
        detenerDictado.current = null;
        entrada.current?.focus();
      },
    });
  };

  const alternarLectura = (m: Respuesta) => {
    if (leyendo === m.id) {
      detenerLectura.current?.();
      return;
    }
    detenerLectura.current?.();
    setLeyendo(m.id);
    detenerLectura.current = deps.leer(m.texto, () => setLeyendo((l) => (l === m.id ? null : l)));
  };

  const enviarFormulario = (e: FormEvent) => {
    e.preventDefault();
    void preguntar(borrador);
  };

  return (
    <main
      id="contenido"
      className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-2xl flex-col gap-4 px-4 py-4"
    >
      <header>
        <h1 className="text-2xl font-bold">Asistente</h1>
        <p className="text-texto-suave">
          Pregunta por estacionamientos reservados, lugares para visitar o la normativa. Las
          respuestas pueden tener errores: revisa el mapa antes de ir.
        </p>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>

      {mensajes.length === 0 ? (
        <section aria-labelledby="titulo-sugerencias" className="rounded-lg bg-superficie p-4">
          {/* Decorativa: el texto ya explica qué hacer (imagen generada con IA, docs/identidad.md). */}
          <Image
            src="/imagenes/asistente-voz.webp"
            alt=""
            width={360}
            height={360}
            unoptimized
            className="mx-auto mb-2 h-32 w-32"
          />
          <h2 id="titulo-sugerencias" className="text-lg font-semibold">
            ¿En qué te ayudo?
          </h2>
          <p className="mt-1">Puedes empezar con una de estas preguntas:</p>
          <ul className="mt-3 flex flex-col gap-2">
            {SUGERENCIAS.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => void preguntar(s)}
                  className="min-h-toque w-full rounded-md border border-primario bg-fondo px-3 py-2 text-left font-semibold text-primario"
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <ol aria-label="Conversación" className="flex flex-1 flex-col gap-3">
          {mensajes.map((m) =>
            m.rol === "persona" ? (
              <li
                key={m.id}
                className="self-end rounded-lg bg-primario px-3 py-2 text-primario-texto"
              >
                <span className="sr-only">Tú: </span>
                {m.texto}
              </li>
            ) : (
              <li key={m.id} className="flex flex-col gap-2 rounded-lg bg-superficie px-3 py-2">
                <span className="sr-only">Asistente: </span>
                {m.tools.length > 0 && (
                  <ul
                    aria-label="Herramientas usadas"
                    className="flex flex-col gap-1 text-sm text-texto-suave"
                  >
                    {m.tools.map((t, i) => (
                      <li key={i}>· {t}</li>
                    ))}
                  </ul>
                )}
                {m.estado === "revisando" && (
                  <p className="rounded border-2 border-alerta px-2 py-1 text-sm font-semibold">
                    Revisando… esta respuesta se va a reemplazar por una verificada.
                  </p>
                )}
                {m.texto ? (
                  <TextoRespuesta texto={m.texto} atenuado={m.estado === "revisando"} />
                ) : (
                  m.estado === "escribiendo" && <p className="text-texto-suave">Escribiendo…</p>
                )}
                {m.reemplazada && (
                  <p className="text-sm text-texto-suave">Respuesta revisada y corregida.</p>
                )}
                {m.propuesta && (
                  <TarjetaConfirmacion
                    propuesta={m.propuesta}
                    onDecidir={(d) => m.propuesta && void decidir(m.id, m.propuesta, d)}
                  />
                )}
                {m.citas.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold">Fuentes</h3>
                    <ul className="flex flex-col gap-1">
                      {m.citas.map((c) => (
                        <li key={c.slug}>
                          <a
                            href={c.fuente_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-toque items-center text-primario underline"
                          >
                            {c.titulo}
                            <span className="sr-only"> (se abre en una pestaña nueva)</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {m.error && (
                  <div
                    role="alert"
                    className="flex flex-col gap-2 rounded border-2 border-error p-2"
                  >
                    <p>{m.error.mensaje}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => m.error && void preguntar(m.error.reintentar)}
                        className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto disabled:opacity-60"
                      >
                        Reintentar
                      </button>
                      {m.error.caido && (
                        <Link
                          href="/"
                          className="inline-flex min-h-toque items-center rounded-md border border-primario px-4 font-semibold text-primario"
                        >
                          Ir al mapa
                        </Link>
                      )}
                    </div>
                  </div>
                )}
                {m.estado === "listo" && m.texto && soporte.lectura && (
                  <button
                    type="button"
                    onClick={() => alternarLectura(m)}
                    aria-pressed={leyendo === m.id}
                    className="min-h-toque self-start rounded-md border border-texto-suave px-3 text-sm font-semibold"
                  >
                    {leyendo === m.id ? "Detener lectura" : "Escuchar"}
                  </button>
                )}
              </li>
            ),
          )}
        </ol>
      )}
      <div ref={final} />

      <form
        onSubmit={enviarFormulario}
        className="sticky bottom-0 flex flex-col gap-2 bg-fondo py-2"
      >
        <label htmlFor="pregunta" className="font-semibold">
          Tu pregunta
        </label>
        <div className="flex gap-2">
          <textarea
            id="pregunta"
            ref={entrada}
            value={borrador}
            maxLength={1_000}
            rows={2}
            onChange={(e) => setBorrador(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void preguntar(borrador);
              }
            }}
            className="min-h-toque flex-1 resize-none rounded-md border border-texto-suave bg-fondo px-3 py-2"
          />
          {soporte.dictado && (
            <button
              type="button"
              onClick={alternarDictado}
              aria-pressed={dictando}
              aria-label={dictando ? "Detener dictado" : "Dictar pregunta"}
              className="min-h-toque min-w-toque rounded-md border border-texto-suave px-3 font-semibold"
            >
              {dictando ? "Detener" : "Dictar"}
            </button>
          )}
          <button
            type="submit"
            disabled={enviando || !borrador.trim()}
            aria-busy={enviando}
            className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto disabled:opacity-60"
          >
            Enviar
          </button>
        </div>
        {dictando && (
          <p role="status" className="text-sm">
            Escuchando… habla con calma. Terminamos tras 4 segundos de silencio, o toca Detener.
          </p>
        )}
        {avisoVozAbierto && (
          <section
            aria-labelledby="titulo-aviso-voz"
            className="flex flex-col gap-2 rounded-md border-2 border-primario p-3"
          >
            <h2 id="titulo-aviso-voz" className="font-semibold">
              Antes de dictar
            </h2>
            <p className="text-sm">{TEXTO_AVISO_VOZ}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => responderAvisoVoz(true)}
                className="min-h-toque rounded-md bg-primario px-4 font-semibold text-primario-texto"
              >
                Entendido, dictar
              </button>
              <button
                type="button"
                onClick={() => responderAvisoVoz(false)}
                className="min-h-toque rounded-md border border-primario px-4 font-semibold text-primario"
              >
                Prefiero escribir
              </button>
            </div>
          </section>
        )}
        {avisoDictado && <p className="text-sm text-error">{avisoDictado}</p>}
        <p className="text-sm text-texto-suave">
          {ubicacion
            ? "Usamos tu ubicación aproximada (unos 100 m) para responder."
            : "Sin tu ubicación, dinos la comuna o un lugar de referencia."}
        </p>
        {!ubicacion && (
          <button
            type="button"
            onClick={() => void usarMiUbicacion()}
            disabled={ubicando}
            aria-busy={ubicando}
            className="min-h-toque self-start rounded-md border border-primario px-3 text-sm font-semibold text-primario disabled:opacity-60"
          >
            {ubicando ? "Buscando tu ubicación…" : "Usar mi ubicación"}
          </button>
        )}
        <p className="text-sm text-texto-suave">
          {TEXTO_AVISO_CHAT}{" "}
          <Link href="/privacidad" className="text-primario underline">
            Privacidad
          </Link>
        </p>
      </form>
    </main>
  );
}

/** Texto del asistente: párrafos y **negritas** (el modelo usa Markdown simple). */
function TextoRespuesta({ texto, atenuado }: { texto: string; atenuado: boolean }) {
  return (
    <div className={atenuado ? "text-texto-suave" : undefined}>
      {texto.split(/\n{2,}/).map((parrafo, i) => (
        <p key={i} className="mt-2 whitespace-pre-line first:mt-0">
          {parrafo
            .split(/(\*\*[^*]+\*\*)/g)
            .map((trozo, j) =>
              trozo.startsWith("**") && trozo.endsWith("**") ? (
                <strong key={j}>{trozo.slice(2, -2)}</strong>
              ) : (
                trozo
              ),
            )}
        </p>
      ))}
    </div>
  );
}

function TarjetaConfirmacion({
  propuesta,
  onDecidir,
}: {
  propuesta: Propuesta;
  onDecidir: (d: "confirmar" | "cancelar") => void;
}) {
  const lugar = propuesta.direccion
    ? `el estacionamiento de ${propuesta.direccion}`
    : "este estacionamiento";
  const estado = NOMBRE_ESTADO[propuesta.estado] ?? propuesta.estado;
  const pregunta = `¿Confirmas reportar ${lugar} como ${estado}?`;
  return (
    <section
      aria-label="Confirmar reporte"
      className="rounded-md border-2 border-primario bg-fondo p-3"
    >
      {propuesta.fase === "confirmada" ? (
        <p className="font-semibold text-exito">Reporte guardado. Gracias por ayudar.</p>
      ) : propuesta.fase === "cancelada" ? (
        <p>Reporte cancelado. No se guardó nada.</p>
      ) : (
        <>
          <p className="font-semibold">{pregunta}</p>
          <p className="text-sm text-texto-suave">
            Nada se guarda hasta que confirmes. La propuesta vence en 5 minutos.
          </p>
          {propuesta.fase === "error" && propuesta.fallo && (
            <p role="alert" className="mt-1 text-error">
              {FALLO_CONFIRMACION[propuesta.fallo]}
            </p>
          )}
          {propuesta.fallo !== "vencida" && propuesta.fallo !== "prohibido" && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={propuesta.fase === "enviando"}
                onClick={() => onDecidir("confirmar")}
                className="min-h-toque flex-1 rounded-md bg-primario px-4 font-semibold text-primario-texto disabled:opacity-60"
              >
                Confirmar
              </button>
              <button
                type="button"
                disabled={propuesta.fase === "enviando"}
                onClick={() => onDecidir("cancelar")}
                className="min-h-toque flex-1 rounded-md border border-texto-suave px-4 font-semibold disabled:opacity-60"
              >
                Cancelar
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
