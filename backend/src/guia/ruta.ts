import { Hono, type Context } from "hono";
import { z } from "zod";
import { ErrorBase } from "../datos/supabase.js";
import { RADIO_MAX_M, dentroDelAlcance } from "../dominio/alcance.js";
import { dentroDeOrigen } from "../dominio/geo.js";
import { redondear } from "../lib/privacidad.js";
import { fallo } from "../lib/resultado.js";
import { TIPOS_LUGAR } from "../lugares/osm.js";
import { MAX_LUGARES, type BuscarLugares } from "../lugares/repositorio.js";
import { puntoDesdeTexto, resumenRuta } from "../tools/consultar-trafico.js";
import type { CalcularRuta } from "../tools/osrm.js";

/** Servicios de la Guía local (spec.md §4.3). Son los mismos que usan las tools del agente. */
export interface DepsGuia {
  lugares: BuscarLugares;
  ruta: CalcularRuta;
}

/** Sin token de la CNE (decisión del 20-dic-2026): los precios se consultan en Bencina en Línea. */
export const ENLACE_PRECIOS_BENCINA = "https://bencinaenlinea.cl";

const coordenadas = {
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radio: z.coerce.number().int().min(100).max(RADIO_MAX_M).default(1_500),
};
const consultaLugares = z.object({
  tipo: z.enum(
    TIPOS_LUGAR.filter((t) => t !== "bencinera") as [
      "parque",
      "restaurante",
      "atractivo",
      "entretencion",
    ],
  ),
  ...coordenadas,
});
const consultaBencineras = z.object({
  ...coordenadas,
  /** Solo por distancia: sin precios no se puede ordenar por precio (pendiente declarado). */
  orden: z.literal("distancia").default("distancia"),
});
const puntoTexto = z
  .string()
  .max(60)
  .transform(
    (t, ctx) => puntoDesdeTexto(t) ?? (ctx.addIssue({ code: "custom", message: "punto" }), z.NEVER),
  );
const consultaTrafico = z.object({ origen: puntoTexto, destino: puntoTexto });

const FUERA = "Por ahora solo cubrimos Santiago Centro, Providencia, Las Condes y Ñuñoa.";
const CACHE_LUGARES = "public, max-age=300, s-maxage=3600";

function sinServicio(c: Context, ruta: string, err: unknown, mensaje: string) {
  const codigo = err instanceof ErrorBase ? err.codigo : "desconocido";
  console.error(JSON.stringify({ evento: "error_datos", ruta, codigo }));
  return c.json(fallo("servicio_no_disponible", mensaje), 503);
}

/**
 * GET /api/lugares, /api/bencineras y /api/trafico: las pestañas de la Guía local.
 * Las coordenadas llegan ya redondeadas por la PWA y se registran con 3 decimales (regla 6).
 */
export function rutaGuia(deps: DepsGuia): Hono {
  const app = new Hono();

  app.get("/lugares", async (c) => {
    const q = consultaLugares.safeParse(c.req.query());
    if (!q.success) {
      return c.json(
        fallo(
          "parametros_invalidos",
          "Revisa tipo (parque, restaurante o atractivo), lat, lng y radio (100 a 3.000 m).",
        ),
        400,
      );
    }
    const { tipo, lat, lng, radio } = q.data;
    if (!dentroDelAlcance(lat, lng)) return c.json(fallo("fuera_de_alcance", FUERA), 400);
    try {
      const lugares = await deps.lugares({ tipo, lat, lng, radio_m: radio });
      c.header("Cache-Control", CACHE_LUGARES);
      return c.json({ lugares: lugares.slice(0, MAX_LUGARES), fuente: "openstreetmap" });
    } catch (err) {
      return sinServicio(c, "lugares", err, "No pudimos cargar los lugares. Inténtalo de nuevo.");
    }
  });

  app.get("/bencineras", async (c) => {
    const q = consultaBencineras.safeParse(c.req.query());
    if (!q.success) {
      return c.json(
        fallo(
          "parametros_invalidos",
          "Revisa lat, lng y radio (100 a 3.000 m). Por ahora solo se ordena por distancia.",
        ),
        400,
      );
    }
    const { lat, lng, radio } = q.data;
    if (!dentroDelAlcance(lat, lng)) return c.json(fallo("fuera_de_alcance", FUERA), 400);
    try {
      const lugares = await deps.lugares({ tipo: "bencinera", lat, lng, radio_m: radio });
      c.header("Cache-Control", CACHE_LUGARES);
      return c.json({
        bencineras: lugares
          .slice(0, MAX_LUGARES)
          .map(({ nombre, comuna, distancia_m, lat, lng }) => ({
            nombre,
            comuna,
            distancia_m,
            lat,
            lng,
          })),
        precios: null,
        enlace_precios: ENLACE_PRECIOS_BENCINA,
        fuente: "openstreetmap",
      });
    } catch (err) {
      return sinServicio(
        c,
        "bencineras",
        err,
        "No pudimos cargar las bencineras. Inténtalo de nuevo.",
      );
    }
  });

  app.get("/trafico", async (c) => {
    const q = consultaTrafico.safeParse(c.req.query());
    if (!q.success) {
      return c.json(fallo("parametros_invalidos", "Envía origen y destino como «lat,lng»."), 400);
    }
    const { origen, destino } = q.data;
    if (!dentroDelAlcance(destino.lat, destino.lng) || !dentroDeOrigen(origen.lat, origen.lng)) {
      return c.json(
        fallo(
          "fuera_de_alcance",
          "El destino debe estar en Santiago Centro, Providencia, Las Condes o Ñuñoa, y el origen en la Región Metropolitana.",
        ),
        400,
      );
    }
    // La ruta nunca falla: sin OSRM usa la estimación local.
    const r = await deps.ruta(
      { lat: redondear(origen.lat), lng: redondear(origen.lng) },
      { lat: redondear(destino.lat), lng: redondear(destino.lng) },
    );
    c.header("Cache-Control", "public, max-age=180");
    return c.json({
      duracion_min: null,
      duracion_sin_trafico_min: r.duracion_min,
      distancia_km: r.distancia_km,
      fuente: r.fuente,
      resumen: resumenRuta(r.duracion_min, r.distancia_km, r.fuente),
      enlace_waze: `https://waze.com/ul?ll=${redondear(destino.lat)},${redondear(destino.lng)}&navigate=yes`,
    });
  });

  return app;
}
