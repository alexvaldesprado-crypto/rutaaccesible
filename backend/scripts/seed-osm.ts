// Carga manual de estacionamientos desde OpenStreetMap (spec.md ADR-12: `npm run seed:osm`).
// - "reservado": cupos para personas con discapacidad registrados en OSM.
// - "publico": estacionamientos de uso público; por norma (Ley 20.422, OGUC 2.4.2) deben tener
//   cupos reservados, estimados con la tabla legal según su capacidad total. No verificados.
// Uso: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno (o en ../.env), luego
//   npm run seed:osm            → upsert idempotente por osm_id
//   npm run seed:osm -- --dry   → solo descarga y cuenta, no escribe
//   npm run seed:osm -- --comuna maipu,la_florida → solo esas comunas
// Escribe comuna por comuna: si Overpass falla a mitad, lo ya cargado queda.
// Datos © OpenStreetMap contributors, licencia ODbL.
import { leerEnv } from "../src/config/env.js";
import {
  aFilas,
  aFilasPublicas,
  COMUNAS_DPA,
  consultaOverpass,
  consultaPublicos,
  respuestaOverpass,
  type Comuna,
  type ElementoOsm,
  type FilaEstacionamiento,
} from "../src/ingesta/osm.js";
import { fetchConReintentos } from "../src/lib/http.js";

const INSTANCIAS = [
  // Primero el espejo de mail.ru: el 20-dic-2026 overpass-api.de estaba saturado y kumi caído.
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const AGENTE = "RutaAccesible-seed/0.1";
const soloContar = process.argv.includes("--dry");
const VUELTAS = 3;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Prueba las instancias en orden y da varias vueltas: las públicas fallan a ratos. */
async function consultar(consulta: string, etiqueta: string): Promise<ElementoOsm[]> {
  for (let vuelta = 1; vuelta <= VUELTAS; vuelta++) {
    if (vuelta > 1) await espera(20_000);
    for (const url of INSTANCIAS) {
      try {
        const res = await fetchConReintentos(
          url,
          {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": AGENTE },
            body: new URLSearchParams({ data: consulta }),
          },
          { intentos: 2, baseMs: 5_000, timeoutMs: 180_000 },
        );
        const cuerpo = respuestaOverpass.safeParse(await res.json().catch(() => null));
        if (res.ok && cuerpo.success) return cuerpo.data.elements;
        console.error(
          JSON.stringify({ evento: "seed_osm_reintento", etiqueta, vuelta, http: res.status }),
        );
      } catch {
        console.error(
          JSON.stringify({ evento: "seed_osm_reintento", etiqueta, vuelta, http: null }),
        );
      }
    }
  }
  throw new Error(`Overpass no respondió para ${etiqueta}`);
}

async function upsert(filas: FilaEstacionamiento[]) {
  const url = leerEnv("SUPABASE_URL");
  const clave = leerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !clave) throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  for (let i = 0; i < filas.length; i += 500) {
    const res = await fetchConReintentos(
      `${url.replace(/\/$/, "")}/rest/v1/estacionamientos?on_conflict=osm_id`,
      {
        method: "POST",
        headers: {
          apikey: clave,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(filas.slice(i, i + 500)),
      },
    );
    if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status}: ${await res.text()}`);
  }
}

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

const resumen: Record<string, { reservados: number; publicos: number }> = {};
const todas: FilaEstacionamiento[] = [];
for (const comuna of comunasPedidas()) {
  const reservados = aFilas(
    await consultar(consultaOverpass(comuna), `${comuna}/reservados`),
    comuna,
  );
  await espera(2_000); // cortesía con Overpass
  const ids = new Set(reservados.map((f) => f.osm_id));
  const publicos = aFilasPublicas(
    await consultar(consultaPublicos(comuna), `${comuna}/publicos`),
    comuna,
    ids,
  );
  resumen[comuna] = { reservados: reservados.length, publicos: publicos.length };
  const filas = [...reservados, ...publicos];
  if (!soloContar && filas.length > 0) await upsert(filas);
  todas.push(...filas);
  console.error(JSON.stringify({ evento: "seed_osm_comuna", comuna, ...resumen[comuna] }));
  await espera(2_000);
}
console.log(
  JSON.stringify({
    evento: "seed_osm",
    modo: soloContar ? "dry" : "upsert",
    total: todas.length,
    por_comuna: resumen,
  }),
);
