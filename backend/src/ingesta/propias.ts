import { createHash } from "node:crypto";
import { z } from "zod";
import { COMUNAS, dentroDelAlcance, type Comuna } from "../dominio/alcance.js";

/** Namespace UUID propio para derivar ids estables de las plazas propias (UUID v5). */
const NAMESPACE = "3f6c1d2e-8b4a-4f6e-9c1a-5d7e2b9a0c41";

/** UUID v5 (RFC 9562, SHA-1) de un nombre dentro de un namespace. */
export function uuidV5(nombre: string, namespace = NAMESPACE): string {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = createHash("sha1").update(ns).update(nombre, "utf8").digest();
  const b = hash.subarray(0, 16);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x50;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Parser CSV mínimo: comas, comillas dobles y "" como comilla escapada. */
export function parsearCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') entreComillas = false;
      else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo);
      if (fila.some((v) => v.trim() !== "")) filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((v) => v.trim() !== "")) filas.push(fila);
  return filas;
}

const COLUMNAS = ["codigo", "comuna", "lat", "lng", "direccion", "capacidad", "verificado_el"];

export const plazaPropia = z
  .object({
    codigo: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{1,40}$/, "solo letras, números, - y _"),
    comuna: z.enum(COMUNAS),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    direccion: z.string().trim().min(3).max(200),
    capacidad: z.coerce.number().int().min(1).max(50),
    verificado_el: z.iso.date(),
  })
  // Atrapa coordenadas invertidas o de otra ciudad.
  .refine((p) => dentroDelAlcance(p.lat, p.lng), {
    message: "la ubicación está fuera de las comunas del alcance",
    path: ["lat"],
  });
export type PlazaPropia = z.infer<typeof plazaPropia>;

export interface FilaPropia {
  id: string;
  comuna: Comuna;
  ubicacion: string;
  direccion: string;
  capacidad: number;
  fuente: "propio";
  verificado: true;
  actualizado_en: string;
}

/** Valida el CSV completo; reúne todos los errores con su número de línea. */
export function leerPlazasPropias(texto: string): { filas: FilaPropia[]; errores: string[] } {
  const [encabezado, ...datos] = parsearCsv(texto);
  const errores: string[] = [];
  if (!encabezado || encabezado.map((c) => c.trim()).join(",") !== COLUMNAS.join(",")) {
    return { filas: [], errores: [`El encabezado debe ser: ${COLUMNAS.join(",")}`] };
  }
  const filas: FilaPropia[] = [];
  const codigos = new Set<string>();
  datos.forEach((valores, i) => {
    const linea = i + 2;
    const r = plazaPropia.safeParse(
      Object.fromEntries(COLUMNAS.map((c, j) => [c, valores[j] ?? ""])),
    );
    if (!r.success) {
      errores.push(
        `Línea ${linea}: ${r.error.issues.map((e) => `${e.path.join(".")} ${e.message}`).join("; ")}`,
      );
      return;
    }
    const p = r.data;
    if (codigos.has(p.codigo)) {
      errores.push(`Línea ${linea}: codigo ${p.codigo} repetido`);
      return;
    }
    codigos.add(p.codigo);
    filas.push({
      id: uuidV5(`propio:${p.codigo}`),
      comuna: p.comuna,
      ubicacion: `SRID=4326;POINT(${p.lng} ${p.lat})`,
      direccion: p.direccion,
      capacidad: p.capacidad,
      fuente: "propio",
      verificado: true,
      actualizado_en: new Date(`${p.verificado_el}T12:00:00Z`).toISOString(),
    });
  });
  return { filas, errores };
}
