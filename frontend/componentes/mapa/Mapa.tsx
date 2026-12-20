"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapaMl, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { PRESENTACION } from "@/lib/formato";
import { COLOR_LINEA, textoLineas, type EstacionMetro } from "@/lib/metro";
import type { PlazaCercana } from "@/lib/plazas";

/** Estilo público de OpenFreeMap, sin clave (ADR-12). La atribución la pone el propio estilo. */
export const ESTILO_MAPA = "https://tiles.openfreemap.org/styles/liberty";
/** Copiado por scripts/copiar-worker-mapa.mjs (predev/prebuild). */
export const URL_WORKER_MAPA = "/vendor/maplibre-gl-worker.mjs";

type Punto = { lat: number; lng: number };
type Libreria = typeof import("maplibre-gl");

export interface PropsMapa {
  centro: Punto;
  usuario: Punto | null;
  plazas: PlazaCercana[];
  cargando: boolean;
  onElegir: (id: string) => void;
  /** Estaciones de Metro a dibujar (vacío = capa apagada). No cambian el encuadre. */
  metro?: EstacionMetro[];
}

function elementoMarcador(p: PlazaCercana, onElegir: (id: string) => void): HTMLElement {
  const pr = PRESENTACION[p.estado_estimado];
  // maplibre posiciona el elemento externo con transform: la forma va en uno interno.
  const el = document.createElement("div");
  // El mapa es visual; la lista de abajo es la alternativa accesible con la misma información.
  el.setAttribute("aria-hidden", "true");
  // De uso público sin reportes: una "P" con borde, distinta de los reservados registrados.
  const publicoSinDatos = p.categoria === "publico" && p.estado_estimado === "sin_datos";
  el.title = publicoSinDatos
    ? `Uso público, no verificado: ${p.direccion ?? "estacionamiento sin dirección"}`
    : `${pr.etiqueta}: ${p.direccion ?? "estacionamiento sin dirección"}`;
  const forma = document.createElement("div");
  forma.className = publicoSinDatos
    ? "marcador marcador-publico"
    : `marcador marcador-${pr.forma} marcador-${p.estado_estimado}`;
  const s = document.createElement("span");
  s.textContent = publicoSinDatos ? "P" : pr.simbolo;
  forma.append(s);
  el.append(forma);
  el.addEventListener("click", () => onElegir(p.id));
  return el;
}

/** Estación: una etiqueta por línea ("L1", "L5") sobre el color de la línea. */
function elementoEstacion(e: EstacionMetro): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.title = `Metro ${e.nombre} (${textoLineas(e.lineas)})`;
  el.className = "estacion-metro";
  for (const l of e.lineas) {
    const s = document.createElement("span");
    s.textContent = l;
    s.style.background = COLOR_LINEA[l].fondo;
    s.style.color = COLOR_LINEA[l].texto;
    el.append(s);
  }
  return el;
}

export function Mapa({ centro, usuario, plazas, cargando, onElegir, metro = [] }: PropsMapa) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaMl | null>(null);
  const lib = useRef<Libreria | null>(null);
  const marcadores = useRef<Marker[]>([]);
  const estaciones = useRef<Marker[]>([]);
  const [listo, setListo] = useState(false);
  const [falla, setFalla] = useState(false);

  // Crea el mapa una sola vez; maplibre se carga solo en el navegador.
  useEffect(() => {
    let vigente = true;
    void import("maplibre-gl")
      .then((ml) => {
        if (!vigente || !contenedor.current) return;
        lib.current = ml;
        ml.setWorkerUrl(URL_WORKER_MAPA);
        const m = new ml.Map({
          container: contenedor.current,
          style: ESTILO_MAPA,
          center: [centro.lng, centro.lat],
          zoom: 15,
          attributionControl: { compact: true },
        });
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        // La atribución compacta parte abierta y tapa marcadores: se pliega en el botón «i».
        m.once("load", () =>
          contenedor.current
            ?.querySelector(".maplibregl-compact-show")
            ?.classList.remove("maplibregl-compact-show"),
        );
        mapa.current = m;
        setListo(true);
      })
      .catch(() => setFalla(true));
    return () => {
      vigente = false;
      mapa.current?.remove();
      mapa.current = null;
    };
    // El centro inicial solo importa al crear el mapa; después se mueve con fitBounds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redibuja marcadores y encuadra la zona cada vez que cambian los resultados.
  useEffect(() => {
    const m = mapa.current;
    const ml = lib.current;
    if (!listo || !m || !ml) return;
    for (const mk of marcadores.current) mk.remove();
    marcadores.current = [];

    if (usuario) {
      const el = document.createElement("div");
      el.className = "marcador-usuario";
      el.setAttribute("aria-hidden", "true");
      marcadores.current.push(
        new ml.Marker({ element: el }).setLngLat([usuario.lng, usuario.lat]).addTo(m),
      );
    }
    const limites = new ml.LngLatBounds([centro.lng, centro.lat], [centro.lng, centro.lat]);
    for (const p of plazas) {
      marcadores.current.push(
        new ml.Marker({ element: elementoMarcador(p, onElegir) })
          .setLngLat([p.lng, p.lat])
          .addTo(m),
      );
      limites.extend([p.lng, p.lat]);
    }
    if (plazas.length)
      m.fitBounds(limites, {
        padding: { top: 48, right: 56, bottom: 56, left: 40 },
        maxZoom: 16,
        duration: 0,
      });
    else m.jumpTo({ center: [centro.lng, centro.lat], zoom: 15 });
  }, [listo, plazas, usuario, centro, onElegir]);

  // Capa de Metro aparte: prenderla o apagarla no mueve el mapa ni redibuja los estacionamientos.
  useEffect(() => {
    const m = mapa.current;
    const ml = lib.current;
    if (!listo || !m || !ml) return;
    for (const mk of estaciones.current) mk.remove();
    estaciones.current = metro.map((e) =>
      new ml.Marker({ element: elementoEstacion(e) }).setLngLat([e.lng, e.lat]).addTo(m),
    );
  }, [listo, metro]);

  return (
    <div
      className="relative h-[45dvh] min-h-64 w-full overflow-hidden rounded-lg bg-superficie"
      aria-busy={cargando}
    >
      {/* maplibre fuerza position: relative en el contenedor: el alto va explícito. */}
      <div
        ref={contenedor}
        className="h-full w-full"
        aria-label="Mapa de estacionamientos"
        role="img"
      />
      {cargando && (
        <div className="absolute inset-0 grid place-items-center bg-white/50" role="presentation">
          <span className="size-10 animate-spin rounded-full border-4 border-primario border-t-transparent" />
          <span className="sr-only">Cargando el mapa…</span>
        </div>
      )}
      {falla && (
        <p className="absolute inset-x-0 top-0 m-2 rounded bg-white p-2 text-sm">
          No pudimos mostrar el mapa en este dispositivo. La lista de abajo tiene los mismos
          estacionamientos.
        </p>
      )}
    </div>
  );
}
