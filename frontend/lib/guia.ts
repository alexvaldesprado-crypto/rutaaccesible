import { z } from "zod";
import { COMUNAS, redondear } from "./alcance";

export type Punto = { lat: number; lng: number };

export const TIPOS_GUIA = ["parque", "restaurante", "atractivo", "entretencion"] as const;
export type TipoGuia = (typeof TIPOS_GUIA)[number];
export const NOMBRE_TIPO: Record<TipoGuia, string> = {
  parque: "Parques",
  restaurante: "Restaurantes y cafés",
  atractivo: "Atractivos",
  entretencion: "Entretención",
};

const lugar = z.object({
  nombre: z.string(),
  comuna: z.enum(COMUNAS),
  distancia_m: z.number(),
  lat: z.number(),
  lng: z.number(),
});
export type LugarGuia = z.infer<typeof lugar>;

const respuestaLugares = z.object({ lugares: z.array(lugar) });
const respuestaBencineras = z.object({
  bencineras: z.array(lugar),
  enlace_precios: z.url(),
});
const respuestaTrafico = z.object({
  duracion_sin_trafico_min: z.number(),
  distancia_km: z.number(),
  fuente: z.enum(["osrm", "estimacion"]),
  resumen: z.string(),
  enlace_waze: z.url(),
});
export type Bencineras = z.infer<typeof respuestaBencineras>;
export type Trafico = z.infer<typeof respuestaTrafico>;

export type FalloGuia = "sin_red" | "servidor";
export type Resultado<T> = { ok: true; datos: T } | { ok: false; fallo: FalloGuia };

async function pedir<T>(
  ruta: string,
  esquema: z.ZodType<T>,
  fetcher: typeof fetch,
  timeoutMs = 12_000,
): Promise<Resultado<T>> {
  let res: Response;
  try {
    res = await fetcher(ruta, { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return { ok: false, fallo: "sin_red" };
  }
  if (!res.ok) return { ok: false, fallo: "servidor" };
  const d = esquema.safeParse(await res.json().catch(() => null));
  return d.success ? { ok: true, datos: d.data } : { ok: false, fallo: "servidor" };
}

/** Coordenadas con 3 decimales (~100 m) en la URL: privacidad, regla 6. */
const coords = (p: Punto) => `lat=${redondear(p.lat)}&lng=${redondear(p.lng)}`;
const texto = (p: Punto) => `${redondear(p.lat)},${redondear(p.lng)}`;

export const RADIO_GUIA = 1_500;

export async function pedirLugares(tipo: TipoGuia, p: Punto, fetcher: typeof fetch = fetch) {
  const r = await pedir(
    `/api/lugares?tipo=${tipo}&${coords(p)}&radio=${RADIO_GUIA}`,
    respuestaLugares,
    fetcher,
  );
  return r.ok ? { ok: true as const, datos: r.datos.lugares } : r;
}

export function pedirBencineras(p: Punto, fetcher: typeof fetch = fetch) {
  return pedir(`/api/bencineras?${coords(p)}&radio=3000`, respuestaBencineras, fetcher);
}

export function pedirTrafico(origen: Punto, destino: Punto, fetcher: typeof fetch = fetch) {
  return pedir(
    `/api/trafico?origen=${encodeURIComponent(texto(origen))}&destino=${encodeURIComponent(texto(destino))}`,
    respuestaTrafico,
    fetcher,
  );
}

/** Enlace para abrir un punto en un mapa externo (sin datos de la persona). */
export function enlaceMapa(p: Punto): string {
  return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`;
}

/**
 * Avisos (decisión del 20-dic-2026): solo enlaces a fuentes oficiales, sin datos copiados ni
 * rankings de barrios. Cada enlace se verificó el 20-dic-2026. Con 28 comunas, solo las 4
 * originales tienen enlace propio; el resto, el directorio oficial (SINIM).
 */
export const AVISOS: { titulo: string; detalle: string; url: string; fuente: string }[] = [
  {
    titulo: "Estado del tránsito y cortes de calles",
    detalle: "Desvíos, obras y eventos que afectan el tránsito en Santiago.",
    url: "https://www.transporteinforma.cl/",
    fuente: "Transporte Informa (Ministerio de Transportes)",
  },
  {
    titulo: "Restricción vehicular",
    detalle: "Dígitos con restricción y calendario vigente.",
    url: "https://mtt.gob.cl/restriccion-vehicular-2026/",
    fuente: "Ministerio de Transportes y Telecomunicaciones",
  },
  {
    titulo: "Estadísticas delictuales por comuna",
    detalle:
      "Datos oficiales a nivel comunal, con su fecha de corte. Úsalos como referencia general.",
    url: "https://cead.minsegpublica.gob.cl/estadisticas-delictuales/",
    fuente: "CEAD, Subsecretaría de Prevención del Delito",
  },
  {
    titulo: "Municipalidad de Santiago",
    detalle: "Eventos, ferias y cierres de calles en Santiago Centro.",
    url: "https://www.munistgo.cl/",
    fuente: "Municipalidad de Santiago",
  },
  {
    titulo: "Municipalidad de Providencia",
    detalle: "Eventos, ferias y cierres de calles en Providencia.",
    url: "https://providencia.cl/",
    fuente: "Municipalidad de Providencia",
  },
  {
    titulo: "Municipalidad de Las Condes",
    detalle: "Eventos, ferias y cierres de calles en Las Condes.",
    url: "https://www.lascondes.cl/",
    fuente: "Municipalidad de Las Condes",
  },
  {
    titulo: "Municipalidad de Ñuñoa",
    detalle: "Eventos, ferias y cierres de calles en Ñuñoa.",
    url: "https://www.nunoa.cl/",
    fuente: "Municipalidad de Ñuñoa",
  },
  {
    titulo: "Las demás municipalidades del Gran Santiago",
    detalle:
      "Ficha y datos de contacto de cada municipalidad, para revisar eventos y cierres de calles en las otras 24 comunas.",
    url: "https://www.sinim.gov.cl/",
    fuente: "SINIM, Subsecretaría de Desarrollo Regional (Subdere)",
  },
];
