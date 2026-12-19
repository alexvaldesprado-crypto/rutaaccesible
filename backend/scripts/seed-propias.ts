// Carga las plazas propias verificadas de supabase/datos/plazas_propias.csv (fuente 'propio').
//   npm run seed:propias -- --dry   → valida y cuenta, no escribe
//   npm run seed:propias            → upsert idempotente por id (UUID v5 del código)
import { readFile } from "node:fs/promises";
import { leerEnv } from "../src/config/env.js";
import { leerPlazasPropias } from "../src/ingesta/propias.js";
import { fetchConReintentos } from "../src/lib/http.js";

const CSV = new URL("../../supabase/datos/plazas_propias.csv", import.meta.url);
const soloContar = process.argv.includes("--dry");

const { filas, errores } = leerPlazasPropias(await readFile(CSV, "utf8"));
if (errores.length > 0) {
  console.error(
    `El CSV tiene ${errores.length} error(es); no se cargó nada:\n${errores.join("\n")}`,
  );
  process.exit(1);
}

if (!soloContar && filas.length > 0) {
  const url = leerEnv("SUPABASE_URL");
  const clave = leerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !clave) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetchConReintentos(
    `${url.replace(/\/$/, "")}/rest/v1/estacionamientos?on_conflict=id`,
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

const porComuna: Record<string, number> = {};
for (const f of filas) porComuna[f.comuna] = (porComuna[f.comuna] ?? 0) + 1;
console.log(
  JSON.stringify({
    evento: "seed_propias",
    modo: soloContar ? "dry" : "upsert",
    total: filas.length,
    por_comuna: porComuna,
  }),
);
