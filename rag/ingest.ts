// Indexa rag/documentos en Supabase (spec.md §8): chunking por encabezados, embeddings voyage-4
// (input_type "document") y upsert en documentos_rag + fragmentos_rag. Idempotente.
//
// Uso (desde la raíz; lee ../.env si existe):
//   npm run rag:ingest                 → indexa solo las fichas que cambiaron
//   npm run rag:ingest -- --dry        → valida y trocea, sin red ni escritura
//   npm run rag:ingest -- --forzar     → vuelve a calcular todos los embeddings
// Variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VOYAGE_API_KEY (solo por nombre).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { restSupabase } from "../backend/src/datos/supabase.js";
import { ingerir, repositorioRagSupabase } from "../backend/src/rag/ingesta.js";
import { embeberConVoyage } from "../backend/src/rag/voyage.js";

const carpeta = fileURLToPath(new URL("./documentos/", import.meta.url));
const nombres = (await readdir(carpeta)).filter((n) => n.endsWith(".md")).sort();
const archivos = await Promise.all(
  nombres.map(async (n) => ({ archivo: n, texto: await readFile(join(carpeta, n), "utf8") })),
);

const soloValidar = process.argv.includes("--dry");
const inicio = Date.now();
const resumen = await ingerir(archivos, {
  repo: repositorioRagSupabase(restSupabase()),
  // Ante un 429 (3 peticiones/min sin método de pago en Voyage) espera 10, 20, 40… segundos.
  embeber: embeberConVoyage(undefined, { intentos: 6, baseMs: 10_000, timeoutMs: 60_000 }),
  forzar: process.argv.includes("--forzar"),
  soloValidar,
});
console.log(
  JSON.stringify({
    evento: "rag_ingest",
    modo: soloValidar ? "dry" : "upsert",
    ...resumen,
    latencia_ms: Date.now() - inicio,
  }),
);
