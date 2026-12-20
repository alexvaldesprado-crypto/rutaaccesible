import { z } from "zod";
import { COMUNAS_DPA, type Comuna } from "../ingesta/osm.js";

export const TIPOS_LUGAR = [
  "parque",
  "restaurante",
  "atractivo",
  "entretencion",
  "bencinera",
] as const;
export type TipoLugar = (typeof TIPOS_LUGAR)[number];

const TURISMO = /^(attraction|museum|gallery|viewpoint|zoo)$/;
/** Restaurantes y cafés (decisión del 20-dic-2026: más datos en la guía). */
const COMIDA = /^(restaurant|cafe)$/;
/** Entretención: vida nocturna, cine, teatro y cultura (decisión del 20-dic-2026). */
const ENTRETENCION =
  /^(bar|pub|biergarten|nightclub|cinema|theatre|arts_centre|events_venue|concert_hall)$/;

/** Una sola consulta por comuna con los 5 tipos (cortesía con Overpass). */
export function consultaLugares(comuna: Comuna): string {
  const dpa = COMUNAS_DPA[comuna];
  return [
    "[out:json][timeout:120];",
    `area["boundary"="administrative"]["dpachile:id"="${dpa}"]->.a;`,
    "(",
    'nwr["leisure"="park"]["name"](area.a);',
    `nwr["amenity"~"${COMIDA.source}"]["name"](area.a);`,
    `nwr["amenity"~"${ENTRETENCION.source}"]["name"](area.a);`,
    `nwr["tourism"~"${TURISMO.source}"]["name"](area.a);`,
    'nwr["amenity"="fuel"](area.a);',
    ");",
    "out center tags;",
  ].join("");
}

const elemento = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
export type ElementoLugar = z.infer<typeof elemento>;
export const respuestaLugares = z.object({ elements: z.array(elemento) });

export function tipoDe(tags: Record<string, string>): TipoLugar | null {
  if (tags["amenity"] === "fuel") return "bencinera";
  const amenity = tags["amenity"] ?? "";
  if (COMIDA.test(amenity)) return "restaurante";
  if (ENTRETENCION.test(amenity)) return "entretencion";
  if (tags["leisure"] === "park") return "parque";
  if (TURISMO.test(tags["tourism"] ?? "")) return "atractivo";
  return null;
}

function nombreDe(tipo: TipoLugar, tags: Record<string, string>): string | null {
  const n = (
    tags["name"] ?? (tipo === "bencinera" ? (tags["brand"] ?? tags["operator"]) : "")
  )?.trim();
  if (n) return n.slice(0, 120);
  return tipo === "bencinera" ? "Bencinera" : null;
}

export interface FilaLugar {
  osm_id: string;
  tipo: TipoLugar;
  nombre: string;
  comuna: Comuna;
  ubicacion: string; // EWKT, lo convierte Postgres a geography
  actualizado_en: string;
}

/** Elementos de Overpass → filas únicas por osm_id; descarta los sin ubicación, tipo o nombre. */
export function aFilasLugar(
  elementos: ElementoLugar[],
  comuna: Comuna,
  ahora = new Date(),
): FilaLugar[] {
  const porId = new Map<string, FilaLugar>();
  for (const e of elementos) {
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    const tipo = tipoDe(e.tags);
    if (lat === undefined || lon === undefined || !tipo) continue;
    if (e.tags["access"] === "private" || e.tags["access"] === "no") continue;
    const nombre = nombreDe(tipo, e.tags);
    if (!nombre) continue;
    const osm_id = `${e.type}/${e.id}`;
    porId.set(osm_id, {
      osm_id,
      tipo,
      nombre,
      comuna,
      ubicacion: `SRID=4326;POINT(${lon} ${lat})`,
      actualizado_en: ahora.toISOString(),
    });
  }
  return [...porId.values()];
}
