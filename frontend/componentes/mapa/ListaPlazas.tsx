import Link from "next/link";
import { NOMBRE_COMUNA } from "@/lib/alcance";
import { distancia, haceCuanto, PRESENTACION } from "@/lib/formato";
import { textoNorma, type PlazaCercana } from "@/lib/plazas";

export function InsigniaEstado({
  estado,
  publico = false,
}: {
  estado: PlazaCercana["estado_estimado"];
  publico?: boolean;
}) {
  if (publico && estado === "sin_datos") {
    return (
      <span className="inline-flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className="marcador marcador-publico size-6! text-sm!">
          <span>P</span>
        </span>
        Uso público, sin verificar
      </span>
    );
  }
  const p = PRESENTACION[estado];
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <span
        aria-hidden="true"
        className={`marcador marcador-${p.forma} marcador-${estado} size-6! text-sm!`}
      >
        <span>{p.simbolo}</span>
      </span>
      {p.etiqueta}
    </span>
  );
}

/** Alternativa accesible al mapa: la misma información, navegable con teclado y lector. */
export function ListaPlazas({ plazas, ahora }: { plazas: PlazaCercana[]; ahora?: number }) {
  return (
    <ul aria-label="Estacionamientos cercanos" className="flex flex-col gap-3">
      {plazas.map((p) => (
        <li key={p.id}>
          <Link
            href={`/estacionamiento/${p.id}`}
            className="flex min-h-toque flex-col gap-1 rounded-lg border border-superficie bg-fondo p-4 shadow-sm hover:bg-superficie"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <InsigniaEstado estado={p.estado_estimado} publico={p.categoria === "publico"} />
              <span className="text-texto-suave">{distancia(p.distancia_m)}</span>
            </span>
            <span className="text-lg">
              {p.direccion ?? "Estacionamiento sin dirección registrada"}
            </span>
            <span className="text-sm text-texto-suave">
              {NOMBRE_COMUNA[p.comuna]}
              {p.categoria === "publico"
                ? ` · ${textoNorma(p)}`
                : p.capacidad
                  ? ` · ${p.capacidad} ${p.capacidad === 1 ? "cupo" : "cupos"}`
                  : ""}
              {p.ultimo_reporte ? ` · último reporte ${haceCuanto(p.ultimo_reporte, ahora)}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function EsqueletoLista() {
  return (
    <ul aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-24 animate-pulse rounded-lg bg-superficie" />
      ))}
    </ul>
  );
}
