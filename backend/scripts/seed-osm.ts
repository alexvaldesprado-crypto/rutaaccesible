// Carga manual de plazas PcD desde OpenStreetMap (spec.md ADR-12: `npm run seed:osm`).
// Uso: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno (o en ../.env), luego
//   npm run seed:osm            → upsert idempotente por osm_id
//   npm run seed:osm -- --dry   → solo descarga y cuenta, no escribe
// Datos © OpenStreetMap contributors, licencia ODbL.
import { leerEnv } from "../src/config/env.js";
import {
  aFilas,
  COMUNAS_DPA,
  consultaOverpass,
  respuestaOverpass,
  type Comuna,
} from "../src/ingesta/osm.js";
import { fetchConReintentos } from "../src/lib/http.js";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const AGENTE = "RutaAccesible-seed/0.1";
const soloContar = process.argv.includes("--dry");

async function descargar(comuna: Comuna) {
  const res = await fetchConReintentos(
    OVERPASS,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": AGENTE },
      body: new URLSearchParams({ data: consultaOverpass(comuna) }),
    },
    { intentos: 5, baseMs: 5_000, timeoutMs: 120_000 },
  );
  if (!res.ok) throw new Error(`Overpass respondió HTTP ${res.status} para ${comuna}`);
  return aFilas(respuestaOverpass.parse(await res.json()).elements, comuna);
}

async function upsert(filas: Awaited<ReturnType<typeof descargar>>) {
  const url = leerEnv("SUPABASE_URL");
  const clave = leerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !clave) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetchConReintentos(
    `${url.replace(/\/$/, "")}/rest/v1/estacionamientos?on_conflict=osm_id`,
    {
      method: "POST",
      headers: {
        apikey: clave,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(filas),
    },
  );
  if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status}: ${await res.text()}`);
}

const resumen: Record<string, number> = {};
const todas = [];
for (const comuna of Object.keys(COMUNAS_DPA) as Comuna[]) {
  const filas = await descargar(comuna);
  resumen[comuna] = filas.length;
  todas.push(...filas);
  await new Promise((r) => setTimeout(r, 2_000)); // cortesía con Overpass
}
if (!soloContar && todas.length > 0) await upsert(todas);
console.log(
  JSON.stringify({
    evento: "seed_osm",
    modo: soloContar ? "dry" : "upsert",
    total: todas.length,
    por_comuna: resumen,
  }),
);
