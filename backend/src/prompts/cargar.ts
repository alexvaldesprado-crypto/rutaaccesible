import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { z } from "zod";

/** Los 6 prompts versionados de prompts/ (spec.md §10). */
export const NOMBRES_PROMPT = [
  "01_system",
  "02_especificacion",
  "03_contenido",
  "04_interfaz",
  "05_codigo",
  "06_evaluacion",
] as const;
export type NombrePrompt = (typeof NOMBRES_PROMPT)[number];

export const cabeceraPrompt = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "version debe ser semver (x.y.z)"),
  fecha: z.union([z.date(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  modelo: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  uso: z.string().min(1),
  esquema_salida: z.record(z.string(), z.unknown()).nullable(),
});
export type CabeceraPrompt = z.infer<typeof cabeceraPrompt>;

export interface Prompt {
  nombre: NombrePrompt;
  cabecera: CabeceraPrompt;
  cuerpo: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;

/** Separa y valida la cabecera YAML del cuerpo del prompt. */
export function parsearPrompt(nombre: NombrePrompt, texto: string): Prompt {
  const partes = FRONT_MATTER.exec(texto);
  if (!partes?.[1] || partes[2] === undefined) {
    throw new Error(`El prompt ${nombre} no tiene cabecera YAML`);
  }
  const cabecera = cabeceraPrompt.parse(parse(partes[1]));
  return { nombre, cabecera, cuerpo: partes[2].trim() };
}

const DIRECTORIO_POR_DEFECTO = new URL("../../../prompts/", import.meta.url);

export async function cargarPrompt(
  nombre: NombrePrompt,
  directorio: URL = DIRECTORIO_POR_DEFECTO,
): Promise<Prompt> {
  const texto = await readFile(new URL(`${nombre}.md`, directorio), "utf8");
  return parsearPrompt(nombre, texto);
}
