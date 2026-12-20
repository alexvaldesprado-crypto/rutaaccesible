// Genera los límites de las comunas del alcance: `npm run comunas:generar`.
// Lee src/dominio/comunas-fuente.ts, descarga cada límite de Nominatim (OpenStreetMap), lo
// simplifica (~50 m) y escribe el mismo archivo en el backend y en el frontend:
//   backend/src/dominio/comunas.generado.ts y frontend/lib/comunas.generado.ts
// Sin red o si Nominatim falla, no escribe nada y termina con código 1.
// Datos © OpenStreetMap contributors, licencia ODbL.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { FUENTE_COMUNAS } from "../src/dominio/comunas-fuente.js";
import { fetchConReintentos } from "../src/lib/http.js";

const AGENTE = "RutaAccesible-seed/0.1";
/** Tolerancia de simplificación de Nominatim, en grados (~50 m). */
const TOLERANCIA = 0.0005;

const anillo = z.array(z.tuple([z.number(), z.number()]));
const respuesta = z.array(
  z.object({
    osm_id: z.number(),
    extratags: z.record(z.string(), z.string()).nullish(),
    geojson: z.discriminatedUnion("type", [
      z.object({ type: z.literal("Polygon"), coordinates: z.array(anillo) }),
      z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(anillo)) }),
    ]),
  }),
);

/** Solo el anillo exterior de cada polígono, a 4 decimales (~10 m) y sin puntos repetidos. */
function anillosExteriores(g: z.infer<typeof respuesta>[number]["geojson"]): [number, number][][] {
  const poligonos = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return poligonos.map((p) => {
    const r = (n: number) => Math.round(n * 1e4) / 1e4;
    const fuera: [number, number][] = [];
    for (const [lng, lat] of p[0] ?? []) {
      const punto: [number, number] = [r(lng), r(lat)];
      const ultimo = fuera.at(-1);
      if (!ultimo || ultimo[0] !== punto[0] || ultimo[1] !== punto[1]) fuera.push(punto);
    }
    return fuera;
  });
}

const ids = FUENTE_COMUNAS.map((c) => `R${c.osm_relacion}`).join(",");
const url =
  "https://nominatim.openstreetmap.org/lookup?" +
  new URLSearchParams({
    osm_ids: ids,
    format: "json",
    extratags: "1",
    polygon_geojson: "1",
    polygon_threshold: String(TOLERANCIA),
  }).toString();

const res = await fetchConReintentos(url, { headers: { "User-Agent": AGENTE } });
if (!res.ok) {
  console.error(`Nominatim respondió ${res.status}; no se escribe nada.`);
  process.exit(1);
}
const filas = respuesta.parse(await res.json());

const datos = FUENTE_COMUNAS.map((c) => {
  const f = filas.find((x) => x.osm_id === c.osm_relacion);
  if (!f) throw new Error(`Nominatim no devolvió la relación ${c.osm_relacion} (${c.nombre}).`);
  const dpa = f.extratags?.["dpachile:id"];
  if (dpa && dpa !== c.dpa)
    throw new Error(`${c.nombre}: DPA ${dpa} en OSM, ${c.dpa} en la fuente.`);
  return { ...c, limites: anillosExteriores(f.geojson) };
});

const contenido = `// Generado por \`npm run comunas:generar -w backend\` desde src/dominio/comunas-fuente.ts.
// No editar a mano. Límites © OpenStreetMap contributors (ODbL), simplificados (~50 m).
export const COMUNAS = ${JSON.stringify(datos.map((c) => c.slug))} as const;
export type Comuna = (typeof COMUNAS)[number];

export interface DatosComuna {
  nombre: string;
  dpa: string;
  lugar: { nombre: string; lat: number; lng: number };
  /** Anillos exteriores [lng, lat] de cada polígono de la comuna. */
  limites: [number, number][][];
}

export const DATOS_COMUNAS: Record<Comuna, DatosComuna> = ${JSON.stringify(
  Object.fromEntries(
    datos.map((c) => [
      c.slug,
      { nombre: c.nombre, dpa: c.dpa, lugar: c.lugar, limites: c.limites },
    ]),
  ),
)};
`;

for (const destino of [
  "../src/dominio/comunas.generado.ts",
  "../../frontend/lib/comunas.generado.ts",
]) {
  writeFileSync(fileURLToPath(new URL(destino, import.meta.url)), contenido);
}
const puntos = datos.reduce((n, c) => n + c.limites.flat().length, 0);
console.log(`Comunas: ${datos.length} · puntos de límite: ${puntos}`);
