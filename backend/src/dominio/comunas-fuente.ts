/**
 * Comunas del alcance (CLAUDE.md regla 8): fuente única. `npm run comunas:generar` descarga sus
 * límites de OpenStreetMap (Nominatim) y escribe `comunas.generado.ts` en el backend y en el
 * frontend. Para agregar una comuna: una fila aquí, regenerar y una migración del tipo `comuna`.
 */
export interface FuenteComuna {
  slug: string;
  nombre: string;
  /** Código DPA (dpachile:id): identifica la comuna en OSM; el nombre no es único. */
  dpa: string;
  /** Relación de OSM con el límite comunal. */
  osm_relacion: number;
  /** Lugar conocido desde el que se busca cuando no hay GPS. */
  lugar: { nombre: string; lat: number; lng: number };
}

export const FUENTE_COMUNAS: FuenteComuna[] = [
  {
    slug: "santiago",
    nombre: "Santiago Centro",
    dpa: "13101",
    osm_relacion: 164609,
    lugar: { nombre: "Plaza de Armas", lat: -33.4378, lng: -70.6505 },
  },
  {
    slug: "providencia",
    nombre: "Providencia",
    dpa: "13123",
    osm_relacion: 162983,
    lugar: { nombre: "Costanera Center", lat: -33.4175, lng: -70.6065 },
  },
  {
    slug: "las_condes",
    nombre: "Las Condes",
    dpa: "13114",
    osm_relacion: 162991,
    lugar: { nombre: "Escuela Militar", lat: -33.4146, lng: -70.5838 },
  },
  {
    slug: "nunoa",
    nombre: "Ñuñoa",
    dpa: "13120",
    osm_relacion: 162993,
    lugar: { nombre: "Plaza Ñuñoa", lat: -33.4545, lng: -70.5975 },
  },
];
