/**
 * npm run obs:reporte -w backend -- <logs.jsonl> [AAAA-MM-DD]
 *
 * Lee los logs exportados de Vercel (`vercel logs --environment production --json`), extrae los
 * eventos estructurados del backend, verifica la regla 6 de privacidad y guarda en el repo:
 *   eval/resultados/observabilidad-eventos-<fecha>.jsonl  (solo los eventos, sin metadatos de Vercel)
 *   eval/resultados/observabilidad-<fecha>.json            (agregados de generarReporte)
 * Falla (exit 1) si algún evento trae coordenadas exactas o campos personales.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  eventosDeLinea,
  generarReporte,
  revisarPrivacidad,
} from "../src/observabilidad/reporte.js";

const [archivo, fecha = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!archivo) {
  console.error("Uso: npm run obs:reporte -w backend -- <logs.jsonl> [AAAA-MM-DD]");
  process.exit(2);
}

const lineas = readFileSync(archivo, "utf8").split("\n");
// Vercel entrega del más nuevo al más viejo: se ordena cronológicamente.
const eventos = lineas.flatMap(eventosDeLinea).reverse();
const problemas = revisarPrivacidad(eventos);
if (problemas.length) {
  console.error(JSON.stringify({ evento: "obs_privacidad_fallo", problemas }, null, 2));
  process.exit(1);
}

const salida = resolve(import.meta.dirname, "../../eval/resultados");
writeFileSync(
  `${salida}/observabilidad-eventos-${fecha}.jsonl`,
  eventos.map((e) => JSON.stringify(e)).join("\n") + "\n",
);
const reporte = {
  fecha,
  fuente: "vercel logs (producción, rutaaccesible-api)",
  ...generarReporte(eventos),
};
writeFileSync(`${salida}/observabilidad-${fecha}.json`, JSON.stringify(reporte, null, 2) + "\n");
console.log(JSON.stringify(reporte, null, 2));
