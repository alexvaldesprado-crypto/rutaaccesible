import { z } from "zod";
import { COMUNAS, DATOS_COMUNAS, type Comuna } from "../dominio/alcance.js";
import { cuposReservadosExigidos } from "../dominio/cupos.js";

/** Comunas del alcance, identificadas por su código DPA (único; "Santiago" no lo es en OSM). */
export const COMUNAS_DPA = Object.fromEntries(
  COMUNAS.map((c) => [c, DATOS_COMUNAS[c].dpa]),
) as Record<Comuna, string>;
export type { Comuna };

/** Consulta Overpass de plazas PcD (spec: parking_space=disabled y capacity:disabled) en una comuna. */
export function consultaOverpass(comuna: Comuna): string {
  const dpa = COMUNAS_DPA[comuna];
  return [
    "[out:json][timeout:90];",
    `area["boundary"="administrative"]["dpachile:id"="${dpa}"]->.a;`,
    "(",
    'nwr["parking_space"="disabled"](area.a);',
    'nwr["amenity"="parking"]["capacity:disabled"](area.a);',
    ");",
    "out center tags;",
  ].join("");
}

/**
 * Estacionamientos de uso público (malls, supermercados, clínicas, edificios) sin cupos
 * reservados registrados en OSM: por norma deben tenerlos (Ley 20.422, OGUC 2.4.2), pero nadie
 * los ha verificado. Se excluyen los privados y los de calle (no son un recinto).
 */
export function consultaPublicos(comuna: Comuna): string {
  const dpa = COMUNAS_DPA[comuna];
  return [
    "[out:json][timeout:120];",
    `area["boundary"="administrative"]["dpachile:id"="${dpa}"]->.a;`,
    'nwr["amenity"="parking"][!"capacity:disabled"]',
    '["access"!~"^(private|no|residents|permit|delivery|employees)$"]',
    '["parking"!~"^(street_side|lane|layby|on_kerb|half_on_kerb|garage_boxes|carports|sheds)$"]',
    "(area.a);",
    "out center tags;",
  ].join("");
}

const elementoOsm = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
export type ElementoOsm = z.infer<typeof elementoOsm>;

export const respuestaOverpass = z.object({ elements: z.array(elementoOsm) });

export interface FilaEstacionamiento {
  osm_id: string;
  comuna: Comuna;
  ubicacion: string; // EWKT, lo convierte Postgres a geography
  direccion: string | null;
  /** Cupos reservados: registrados en OSM ("reservado") o exigidos por norma ("publico"). */
  capacidad: number;
  categoria: "reservado" | "publico";
  /** Total de estacionamientos del recinto, si OSM lo trae. */
  cupos_totales: number | null;
  fuente: "osm";
  verificado: false;
  actualizado_en: string;
}

/** Accesos que impiden el uso público de la plaza. */
const ACCESO_EXCLUIDO = new Set(["private", "no"]);
const ACCESO_NO_PUBLICO = new Set([
  "private",
  "no",
  "residents",
  "permit",
  "delivery",
  "employees",
]);

/** capacity:disabled puede ser un número o "yes"; "no"/"0" significa que no hay plazas PcD. */
export function capacidadPcd(tags: Record<string, string>): number | null {
  if (tags["parking_space"] === "disabled") {
    const n = Number.parseInt(tags["capacity"] ?? "1", 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }
  const valor = (tags["capacity:disabled"] ?? "").trim().toLowerCase();
  if (valor === "yes") return 1;
  const n = Number.parseInt(valor, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function direccionOsm(tags: Record<string, string>): string | null {
  const calle = tags["addr:street"];
  const numero = tags["addr:housenumber"];
  if (calle) return numero ? `${calle} ${numero}` : calle;
  return tags["name"] ?? tags["operator"] ?? tags["brand"] ?? null;
}

/** Convierte un elemento OSM en fila de `estacionamientos`, o null si no aplica. */
export function aFila(
  el: ElementoOsm,
  comuna: Comuna,
  ahora: Date = new Date(),
): FilaEstacionamiento | null {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  if (ACCESO_EXCLUIDO.has(el.tags["access"] ?? "")) return null;
  const capacidad = capacidadPcd(el.tags);
  if (capacidad === null) return null;
  return {
    osm_id: `${el.type}/${el.id}`,
    comuna,
    ubicacion: `SRID=4326;POINT(${lon} ${lat})`,
    direccion: direccionOsm(el.tags),
    capacidad,
    categoria: "reservado",
    cupos_totales: totalOsm(el.tags),
    fuente: "osm",
    verificado: false,
    actualizado_en: ahora.toISOString(),
  };
}

/** `capacity` de OSM como número positivo, o null. */
export function totalOsm(tags: Record<string, string>): number | null {
  const n = Number.parseInt(tags["capacity"] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Estacionamiento de uso público → fila "publico" con los cupos que exige la norma (mín. 1). */
export function aFilaPublica(
  el: ElementoOsm,
  comuna: Comuna,
  ahora: Date = new Date(),
): FilaEstacionamiento | null {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return null;
  if (el.tags["amenity"] !== "parking" || "capacity:disabled" in el.tags) return null;
  if (ACCESO_NO_PUBLICO.has(el.tags["access"] ?? "")) return null;
  const total = totalOsm(el.tags);
  return {
    osm_id: `${el.type}/${el.id}`,
    comuna,
    ubicacion: `SRID=4326;POINT(${lon} ${lat})`,
    direccion: direccionOsm(el.tags),
    capacidad: cuposReservadosExigidos(total) ?? 1,
    categoria: "publico",
    cupos_totales: total,
    fuente: "osm",
    verificado: false,
    actualizado_en: ahora.toISOString(),
  };
}

/** Filas públicas únicas; las que ya están como reservadas no se repiten. */
export function aFilasPublicas(
  elementos: ElementoOsm[],
  comuna: Comuna,
  reservadas: Set<string>,
  ahora = new Date(),
) {
  const porId = new Map<string, FilaEstacionamiento>();
  for (const el of elementos) {
    const fila = aFilaPublica(el, comuna, ahora);
    if (fila && !reservadas.has(fila.osm_id)) porId.set(fila.osm_id, fila);
  }
  return [...porId.values()];
}

/** Filas únicas por osm_id (un elemento puede coincidir con ambas condiciones). */
export function aFilas(elementos: ElementoOsm[], comuna: Comuna, ahora = new Date()) {
  const porId = new Map<string, FilaEstacionamiento>();
  for (const el of elementos) {
    const fila = aFila(el, comuna, ahora);
    if (fila) porId.set(fila.osm_id, fila);
  }
  return [...porId.values()];
}
