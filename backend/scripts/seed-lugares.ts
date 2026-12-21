// Carga manual de lugares de la guía local desde OpenStreetMap: `npm run seed:lugares`.
// Parques, restaurantes, atractivos y bencineras de las 4 comunas (decisión del 19-dic-2026).
// Uso: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno (o en ../.env), luego
//   npm run seed:lugares            → upsert por osm_id y borra lo que ya no está en OSM
//   npm run seed:lugares -- --dry   → solo descarga y cuenta, no escribe
//   npm run seed:lugares -- --comuna nunoa   → solo una comuna (para reintentar la que falló)
// Si Overpass no responde para una comuna, esa comuna conserva sus datos anteriores, se sigue con
// las demás y el script termina con código 1.
// Datos © OpenStreetMap contributors, licencia ODbL.
import { leerEnv } from "../src/config/env.js";
import { COMUNAS_DPA, type Comuna } from "../src/ingesta/osm.js";
import { fetchConReintentos } from "../src/lib/http.js";
import {
  aFilasLugar,
  consultaLugares,
  respuestaLugares,
  type FilaLugar,
} from "../src/lugares/osm.js";

const INSTANCIAS = [
  // Primero el espejo de mail.ru: el 20-dic-2026 overpass-api.de estaba saturado y kumi caído.
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const AGENTE = "RutaAccesible-seed/0.1";
const LOTE = 500;
const soloContar = process.argv.includes("--dry");
const VUELTAS = 3;
const PAUSA_VUELTA_MS = 30_000;

/** `--comuna maipu,la_florida` limita la carga a esas comunas (por defecto, todas). */
function comunasPedidas(): Comuna[] {
  const i = process.argv.indexOf("--comuna");
  const todas = Object.keys(COMUNAS_DPA) as Comuna[];
  if (i < 0) return todas;
  const pedidas = (process.argv[i + 1] ?? "").split(",").filter(Boolean);
  const malas = pedidas.filter((c) => !todas.includes(c as Comuna));
  if (pedidas.length === 0 || malas.length > 0)
    throw new Error(`--comuna debe ser una lista de: ${todas.join(", ")}`);
  return pedidas as Comuna[];
}

/**
 * Prueba las instancias en orden, con reintentos largos (es un script, no una petición), y da
 * varias vueltas: ambas instancias públicas fallan a ratos (502, timeout o HTML con 200).
 */
async function descargar(comuna: Comuna, ahora: Date): Promise<FilaLugar[] | null> {
  for (let vuelta = 1; vuelta <= VUELTAS; vuelta++) {
    if (vuelta > 1) await new Promise((r) => setTimeout(r, PAUSA_VUELTA_MS));
    const filas = await unaVuelta(comuna, ahora, vuelta);
    if (filas) return filas;
  }
  return null;
}

async function unaVuelta(comuna: Comuna, ahora: Date, vuelta: number): Promise<FilaLugar[] | null> {
  for (const url of INSTANCIAS) {
    try {
      const res = await fetchConReintentos(
        url,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": AGENTE },
          body: new URLSearchParams({ data: consultaLugares(comuna) }),
        },
        { intentos: 3, baseMs: 5_000, timeoutMs: 150_000 },
      );
      const cuerpo = respuestaLugares.safeParse(await res.json().catch(() => null));
      if (res.ok && cuerpo.success) return aFilasLugar(cuerpo.data.elements, comuna, ahora);
      console.error(
        JSON.stringify({
          evento: "seed_lugares_reintento",
          comuna,
          vuelta,
          instancia: url,
          http: res.status,
        }),
      );
    } catch {
      console.error(
        JSON.stringify({
          evento: "seed_lugares_reintento",
          comuna,
          vuelta,
          instancia: url,
          http: null,
        }),
      );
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

async function upsert(filas: FilaLugar[]) {
  for (let i = 0; i < filas.length; i += LOTE) {
    const res = await rest("lugares?on_conflict=osm_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(filas.slice(i, i + LOTE)),
    });
    if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status}: ${await res.text()}`);
  }
}

/** Lo que no vino en esta descarga ya no está en OSM (o cambió de comuna): se borra. */
async function borrarAntiguos(comuna: Comuna, inicio: Date) {
  const res = await rest(
    `lugares?comuna=eq.${comuna}&actualizado_en=lt.${encodeURIComponent(inicio.toISOString())}`,
    { method: "DELETE", headers: { Prefer: "return=minimal" } },
  );
  if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status} al limpiar ${comuna}`);
}

const inicio = new Date();
const resumen: Record<string, Record<string, number>> = {};
const fallidas: Comuna[] = [];
for (const comuna of comunasPedidas()) {
  const filas = await descargar(comuna, inicio);
  if (!filas) {
    fallidas.push(comuna); // conserva lo que ya había en la base
    continue;
  }
  const conteo: Record<string, number> = {};
  for (const f of filas) {
    conteo[f.tipo] = (conteo[f.tipo] ?? 0) + 1;
  }
  resumen[comuna] = conteo;
  if (!soloContar && filas.length > 0) {
    await upsert(filas);
    await borrarAntiguos(comuna, inicio);
  }
  await new Promise((r) => setTimeout(r, 3_000)); // cortesía con Overpass
}
console.log(
  JSON.stringify({
    evento: "seed_lugares",
    modo: soloContar ? "dry" : "upsert",
    por_comuna: resumen,
    fallidas,
  }),
);
if (fallidas.length > 0) process.exitCode = 1;
