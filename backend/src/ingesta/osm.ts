import { z } from "zod";

/** Las 4 comunas del alcance, identificadas por su código DPA (único; "Santiago" no lo es en OSM). */
export const COMUNAS_DPA = {
  santiago: "13101",
  providencia: "13123",
  las_condes: "13114",
  nunoa: "13120",
} as const;
export type Comuna = keyof typeof COMUNAS_DPA;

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
  capacidad: number;
  fuente: "osm";
  verificado: false;
  actualizado_en: string;
}

/** Accesos que impiden el uso público de la plaza. */
const ACCESO_EXCLUIDO = new Set(["private", "no"]);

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
  return tags["name"] ?? null;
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
    fuente: "osm",
    verificado: false,
    actualizado_en: ahora.toISOString(),
  };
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
