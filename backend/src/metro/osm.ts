import { z } from "zod";

/**
 * Líneas del Metro de Santiago en operación. OSM ya tiene mapeada la Línea 7 (en construcción) y
 * extensiones propuestas sin marcarlas como tales: solo se cargan estas. Cuando abra la L7, se
 * agrega aquí.
 */
export const LINEAS_EN_OPERACION = ["L1", "L2", "L3", "L4", "L4A", "L5", "L6"] as const;
export type Linea = (typeof LINEAS_EN_OPERACION)[number];

/** Caja del Gran Santiago (sur, oeste, norte, este): cubre la red completa, no solo las 4 comunas. */
const CAJA_RED = "-33.65,-70.85,-33.30,-70.45";
const RED = "Metro de Santiago";
/** Un andén o punto de parada a más de esto de una estación no se le asigna. */
const DISTANCIA_MAX_M = 350;

/** Relaciones de cada línea, sus paradas y las estaciones, en una sola consulta. */
export function consultaMetro(): string {
  return [
    "[out:json][timeout:180];",
    `rel["route"="subway"]["network"="${RED}"](${CAJA_RED})->.rutas;`,
    "node(r.rutas)->.paradas;",
    `node["railway"="station"]["station"="subway"](${CAJA_RED})->.estaciones;`,
    "(.rutas;.paradas;.estaciones;);",
    "out body;",
  ].join("");
}

const nodo = z.object({
  type: z.literal("node"),
  id: z.number().int(),
  lat: z.number(),
  lon: z.number(),
  tags: z.record(z.string(), z.string()).default({}),
});
const relacion = z.object({
  type: z.literal("relation"),
  id: z.number().int(),
  members: z.array(z.object({ type: z.string(), ref: z.number().int(), role: z.string() })),
  tags: z.record(z.string(), z.string()).default({}),
});
export const respuestaMetro = z.object({
  elements: z.array(z.union([nodo, relacion, z.object({ type: z.string() })])),
});
type Nodo = z.infer<typeof nodo>;
type Relacion = z.infer<typeof relacion>;

export interface FilaEstacion {
  osm_id: string;
  nombre: string;
  lineas: Linea[];
  ubicacion: string; // EWKT, lo convierte Postgres a geography
  actualizado_en: string;
}

function metros(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = (g: number) => (g * Math.PI) / 180;
  const x =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x));
}

const esLinea = (ref: string | undefined): ref is Linea =>
  (LINEAS_EN_OPERACION as readonly string[]).includes(ref ?? "");

/**
 * Elementos de Overpass → estaciones con sus líneas. Cada parada de una línea en operación se
 * asigna a la estación más cercana (≤ 350 m): así una estación de combinación queda con todas sus
 * líneas. Se descartan las estaciones sin línea en operación (p. ej., las de la L7).
 */
export function aFilasEstacion(
  elementos: z.infer<typeof respuestaMetro>["elements"],
  ahora = new Date(),
): FilaEstacion[] {
  const nodos = new Map<number, Nodo>();
  const relaciones: Relacion[] = [];
  for (const e of elementos) {
    const n = nodo.safeParse(e);
    if (n.success) nodos.set(n.data.id, n.data);
    const r = relacion.safeParse(e);
    if (r.success) relaciones.push(r.data);
  }
  const estaciones = [...nodos.values()].filter(
    (n) => n.tags["railway"] === "station" && n.tags["station"] === "subway" && n.tags["name"],
  );
  const lineas = new Map<number, Set<Linea>>();
  for (const r of relaciones) {
    const ref = r.tags["ref"];
    if (!esLinea(ref) || r.tags["network"] !== RED) continue;
    for (const m of r.members) {
      const parada = m.type === "node" ? nodos.get(m.ref) : undefined;
      if (!parada) continue;
      let cerca: Nodo | null = null;
      let dist = Infinity;
      for (const s of estaciones) {
        const d = metros(s, parada);
        if (d < dist) [cerca, dist] = [s, d];
      }
      if (cerca && dist <= DISTANCIA_MAX_M) {
        const set = lineas.get(cerca.id) ?? new Set<Linea>();
        set.add(ref);
        lineas.set(cerca.id, set);
      }
    }
  }
  return estaciones.flatMap((s) => {
    const ls = lineas.get(s.id);
    if (!ls?.size) return [];
    return [
      {
        osm_id: `node/${s.id}`,
        nombre: (s.tags["name"] ?? "").trim().slice(0, 120),
        lineas: LINEAS_EN_OPERACION.filter((l) => ls.has(l)),
        ubicacion: `SRID=4326;POINT(${s.lon} ${s.lat})`,
        actualizado_en: ahora.toISOString(),
      },
    ];
  });
}
