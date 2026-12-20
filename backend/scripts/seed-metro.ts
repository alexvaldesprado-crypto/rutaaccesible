// Carga manual de las estaciones del Metro de Santiago desde OpenStreetMap: `npm run seed:metro`.
// Red completa de las líneas en operación (LINEAS_EN_OPERACION en src/metro/osm.ts).
// Uso: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno (o en ../.env), luego
//   npm run seed:metro            → upsert por osm_id y borra lo que ya no está en OSM
//   npm run seed:metro -- --dry   → solo descarga y cuenta, no escribe
// Si Overpass no responde, la base conserva sus datos y el script termina con código 1.
// Datos © OpenStreetMap contributors, licencia ODbL.
import { leerEnv } from "../src/config/env.js";
import { fetchConReintentos } from "../src/lib/http.js";
import {
  aFilasEstacion,
  consultaMetro,
  respuestaMetro,
  type FilaEstacion,
} from "../src/metro/osm.js";

const INSTANCIAS = [
  // Primero el espejo de mail.ru: el 20-dic-2026 overpass-api.de estaba saturado y kumi caído.
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const AGENTE = "RutaAccesible-seed/0.1";
const soloContar = process.argv.includes("--dry");
const VUELTAS = 3;
const PAUSA_VUELTA_MS = 30_000;

/** Prueba las instancias en orden y da varias vueltas: las públicas fallan a ratos. */
async function descargar(ahora: Date): Promise<FilaEstacion[] | null> {
  for (let vuelta = 1; vuelta <= VUELTAS; vuelta++) {
    if (vuelta > 1) await new Promise((r) => setTimeout(r, PAUSA_VUELTA_MS));
    for (const url of INSTANCIAS) {
      try {
        const res = await fetchConReintentos(
          url,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "User-Agent": AGENTE,
            },
            body: new URLSearchParams({ data: consultaMetro() }),
          },
          { intentos: 3, baseMs: 5_000, timeoutMs: 200_000 },
        );
        const cuerpo = respuestaMetro.safeParse(await res.json().catch(() => null));
        if (res.ok && cuerpo.success) return aFilasEstacion(cuerpo.data.elements, ahora);
        console.error(
          JSON.stringify({
            evento: "seed_metro_reintento",
            vuelta,
            instancia: url,
            http: res.status,
          }),
        );
      } catch {
        console.error(
          JSON.stringify({ evento: "seed_metro_reintento", vuelta, instancia: url, http: null }),
        );
      }
    }
  }
  return null;
}

function rest(ruta: string, init: RequestInit) {
  const url = leerEnv("SUPABASE_URL");
  const clave = leerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !clave) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  return fetchConReintentos(`${url.replace(/\/$/, "")}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey: clave, "Content-Type": "application/json", ...init.headers },
  });
}

const inicio = new Date();
const filas = await descargar(inicio);
if (!filas) {
  console.error(JSON.stringify({ evento: "seed_metro", error: "overpass_no_disponible" }));
  process.exit(1);
}
const porLinea: Record<string, number> = {};
for (const f of filas) for (const l of f.lineas) porLinea[l] = (porLinea[l] ?? 0) + 1;

// Una descarga vacía o muy corta es un error de Overpass, no la red: no se borra nada.
const MINIMO = 100;
if (!soloContar && filas.length >= MINIMO) {
  const res = await rest("estaciones_metro?on_conflict=osm_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(filas),
  });
  if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status}: ${await res.text()}`);
  const borrar = await rest(
    `estaciones_metro?actualizado_en=lt.${encodeURIComponent(inicio.toISOString())}`,
    { method: "DELETE", headers: { Prefer: "return=minimal" } },
  );
  if (!borrar.ok) throw new Error(`Supabase respondió HTTP ${borrar.status} al limpiar`);
}
console.log(
  JSON.stringify({
    evento: "seed_metro",
    modo: soloContar ? "dry" : filas.length >= MINIMO ? "upsert" : "omitido_por_pocas_filas",
    estaciones: filas.length,
    por_linea: porLinea,
  }),
);
if (!soloContar && filas.length < MINIMO) process.exitCode = 1;
