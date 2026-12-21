import { parse as parsearYaml } from "yaml";
import { COMUNAS } from "../dominio/alcance.js";
import { z } from "zod";

/** Cabecera YAML de una ficha (spec.md §8 y rag/README.md). */
export const cabeceraFicha = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug: minúsculas, números y guiones"),
  titulo: z.string().min(5),
  fuente_url: z.url({ protocol: /^https$/ }),
  fecha_fuente: z.iso.date(),
  grupo: z.enum(["normativa", "ordenanza", "guia", "lugares", "app"]),
  comuna: z.enum(COMUNAS).optional(),
  revisado_el: z.iso.date(),
});
export type CabeceraFicha = z.infer<typeof cabeceraFicha>;

export interface Seccion {
  titulo: string;
  texto: string;
}

export interface Ficha {
  cabecera: CabeceraFicha;
  secciones: Seccion[];
}

export interface Fragmento {
  seccion: string;
  contenido: string;
}

/** Marcadores de borrador: una ficha que los contenga no se indexa (rag/README.md). */
const MARCADORES = ["[VERIFICAR]", "[COMPLETAR"];

/** Secciones que no aportan contenido citable y no se indexan. */
const SECCIONES_OMITIDAS = new Set(["fuentes"]);

/** ~500 tokens ≈ 2.000 caracteres en español; 15 % de solapamiento (spec.md §8). */
export const MAX_CARACTERES = 2_000;
export const SOLAPAMIENTO = 0.15;

export class FichaInvalida extends Error {
  constructor(
    readonly archivo: string,
    motivo: string,
  ) {
    super(`${archivo}: ${motivo}`);
    this.name = "FichaInvalida";
  }
}

/** Interpreta una ficha Markdown y valida su cabecera. Lanza FichaInvalida con el motivo. */
export function parsearFicha(archivo: string, texto: string): Ficha {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(texto);
  if (!m) throw new FichaInvalida(archivo, "falta la cabecera YAML entre líneas ---");
  const [, yaml = "", cuerpo = ""] = m;

  const marcador = MARCADORES.find((x) => texto.includes(x));
  if (marcador) throw new FichaInvalida(archivo, `contiene el marcador de borrador ${marcador}`);

  let crudo: unknown;
  try {
    // El YAML deja fechas como texto (sin conversión a Date) para validarlas con Zod.
    crudo = parsearYaml(yaml, { schema: "core" });
  } catch {
    throw new FichaInvalida(archivo, "cabecera YAML inválida");
  }
  const cabecera = cabeceraFicha.safeParse(crudo);
  if (!cabecera.success) {
    const campos = cabecera.error.issues.map((i) => i.path.join(".") || "cabecera").join(", ");
    throw new FichaInvalida(archivo, `cabecera inválida (${campos})`);
  }
  const esperado = archivo.replace(/^.*\//, "").replace(/\.md$/, "");
  if (cabecera.data.slug !== esperado) {
    throw new FichaInvalida(archivo, `el slug "${cabecera.data.slug}" no coincide con el archivo`);
  }

  const secciones = dividirSecciones(cuerpo);
  if (secciones.length === 0) throw new FichaInvalida(archivo, "no tiene contenido");
  return { cabecera: cabecera.data, secciones };
}

/** Divide el cuerpo por encabezados `##`. El texto antes del primero es el «Resumen». */
export function dividirSecciones(cuerpo: string): Seccion[] {
  const sinComentarios = cuerpo.replace(/<!--[\s\S]*?-->/g, "");
  const secciones: Seccion[] = [];
  let actual: Seccion = { titulo: "Resumen", texto: "" };
  for (const linea of sinComentarios.split(/\r?\n/)) {
    const h2 = /^##\s+(.+?)\s*$/.exec(linea);
    if (h2?.[1]) {
      secciones.push(actual);
      actual = { titulo: h2[1], texto: "" };
    } else if (!/^#\s/.test(linea)) {
      actual.texto += `${linea}\n`;
    }
  }
  secciones.push(actual);
  return secciones
    .map((s) => ({ titulo: s.titulo, texto: s.texto.trim() }))
    .filter((s) => s.texto !== "" && !SECCIONES_OMITIDAS.has(s.titulo.toLowerCase()));
}

/**
 * Trocea una sección larga en ventanas de hasta `max` caracteres que se solapan un 15 %, cortando
 * en límites de párrafo, oración o palabra. Una sección corta queda en un solo trozo.
 */
export function trocear(texto: string, max = MAX_CARACTERES, solape = SOLAPAMIENTO): string[] {
  if (texto.length <= max) return [texto];
  const paso = Math.floor(max * (1 - solape));
  const trozos: string[] = [];
  let inicio = 0;
  while (inicio < texto.length) {
    let fin = Math.min(inicio + max, texto.length);
    if (fin < texto.length) fin = cortarEn(texto, inicio + paso, fin);
    trozos.push(texto.slice(inicio, fin).trim());
    if (fin >= texto.length) break;
    // El siguiente trozo empieza un 15 % antes del corte, en un límite de palabra.
    const retroceso = Math.floor(max * solape);
    const desde = Math.max(inicio + 1, fin - retroceso);
    const espacio = texto.indexOf(" ", desde);
    inicio = espacio === -1 || espacio >= fin ? desde : espacio + 1;
  }
  return trozos.filter((t) => t !== "");
}

/** Mejor punto de corte entre `desde` y `hasta`: fin de párrafo, de oración o espacio. */
function cortarEn(texto: string, desde: number, hasta: number): number {
  const tramo = texto.slice(desde, hasta);
  for (const sep of ["\n\n", ". ", " "]) {
    const i = tramo.lastIndexOf(sep);
    if (i !== -1) return desde + i + sep.length;
  }
  return hasta;
}

/**
 * Fragmentos de una ficha. Cada uno empieza con el título de la ficha y de la sección, para que
 * el embedding y la búsqueda léxica tengan el contexto aunque se recupere suelto.
 */
export function fragmentar(ficha: Ficha): Fragmento[] {
  return ficha.secciones.flatMap((s) =>
    trocear(s.texto).map((trozo) => ({
      seccion: s.titulo,
      contenido: `${ficha.cabecera.titulo}\n## ${s.titulo}\n\n${trozo}`,
    })),
  );
}
