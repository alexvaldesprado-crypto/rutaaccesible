/**
 * Comunas del alcance (CLAUDE.md regla 8): las 4 originales y el resto del Gran Santiago con
 * Metro. Fuente única. `npm run comunas:generar` descarga sus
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
  // Gran Santiago con Metro (20-dic-2026): comunas con al menos una estación en operación,
  // más San Joaquín (estaciones en su límite) y Vitacura (rodeada por el alcance; Línea 7).
  // El lugar conocido es una estación de Metro céntrica de la comuna (o un lugar conocido si
  // sus estaciones están en el límite con otra).
  {
    slug: "cerrillos",
    nombre: "Cerrillos",
    dpa: "13102",
    osm_relacion: 168260,
    lugar: { nombre: "Metro Cerrillos", lat: -33.4834, lng: -70.6956 },
  },
  {
    slug: "conchali",
    nombre: "Conchalí",
    dpa: "13104",
    osm_relacion: 190910,
    lugar: { nombre: "Metro Conchalí", lat: -33.3979, lng: -70.6696 },
  },
  {
    slug: "el_bosque",
    nombre: "El Bosque",
    dpa: "13105",
    osm_relacion: 191203,
    lugar: { nombre: "Metro El Bosque", lat: -33.5466, lng: -70.6668 },
  },
  {
    slug: "estacion_central",
    nombre: "Estación Central",
    dpa: "13106",
    osm_relacion: 168058,
    lugar: { nombre: "Metro Universidad de Santiago", lat: -33.4528, lng: -70.6865 },
  },
  {
    slug: "independencia",
    nombre: "Independencia",
    dpa: "13108",
    osm_relacion: 168060,
    lugar: { nombre: "Metro Hospitales", lat: -33.4177, lng: -70.6565 },
  },
  {
    slug: "la_cisterna",
    nombre: "La Cisterna",
    dpa: "13109",
    osm_relacion: 191200,
    lugar: { nombre: "Metro La Cisterna", lat: -33.5373, lng: -70.6643 },
  },
  {
    slug: "la_florida",
    nombre: "La Florida",
    dpa: "13110",
    osm_relacion: 224590,
    lugar: { nombre: "Metro Bellavista de La Florida", lat: -33.5195, lng: -70.6 },
  },
  {
    slug: "la_granja",
    nombre: "La Granja",
    dpa: "13111",
    osm_relacion: 191220,
    lugar: { nombre: "Metro La Granja", lat: -33.5411, lng: -70.616 },
  },
  {
    slug: "la_reina",
    nombre: "La Reina",
    dpa: "13113",
    osm_relacion: 162992,
    lugar: { nombre: "Metro Plaza Egaña", lat: -33.4535, lng: -70.5708 },
  },
  {
    slug: "lo_prado",
    nombre: "Lo Prado",
    dpa: "13117",
    osm_relacion: 168268,
    lugar: { nombre: "Metro Lo Prado", lat: -33.4434, lng: -70.7168 },
  },
  {
    slug: "macul",
    nombre: "Macul",
    dpa: "13118",
    osm_relacion: 191190,
    lugar: { nombre: "Estadio Monumental", lat: -33.5065, lng: -70.6061 },
  },
  {
    slug: "maipu",
    nombre: "Maipú",
    dpa: "13119",
    osm_relacion: 168259,
    lugar: { nombre: "Metro Plaza de Maipú", lat: -33.5102, lng: -70.757 },
  },
  {
    slug: "pedro_aguirre_cerda",
    nombre: "Pedro Aguirre Cerda",
    dpa: "13121",
    osm_relacion: 168057,
    lugar: { nombre: "Metro Presidente Pedro Aguirre Cerda", lat: -33.4787, lng: -70.6648 },
  },
  {
    slug: "penalolen",
    nombre: "Peñalolén",
    dpa: "13122",
    osm_relacion: 164137,
    lugar: { nombre: "Metro Quilín", lat: -33.4883, lng: -70.5804 },
  },
  {
    slug: "pudahuel",
    nombre: "Pudahuel",
    dpa: "13124",
    osm_relacion: 168269,
    lugar: { nombre: "Metro Pudahuel", lat: -33.4449, lng: -70.7411 },
  },
  {
    slug: "puente_alto",
    nombre: "Puente Alto",
    dpa: "13201",
    osm_relacion: 166571,
    lugar: { nombre: "Metro Plaza de Puente Alto", lat: -33.6095, lng: -70.5758 },
  },
  {
    slug: "quilicura",
    nombre: "Quilicura",
    dpa: "13125",
    osm_relacion: 164102,
    lugar: { nombre: "Metro Plaza Quilicura", lat: -33.3657, lng: -70.7289 },
  },
  {
    slug: "quinta_normal",
    nombre: "Quinta Normal",
    dpa: "13126",
    osm_relacion: 168059,
    lugar: { nombre: "Metro Gruta de Lourdes", lat: -33.438, lng: -70.691 },
  },
  {
    slug: "recoleta",
    nombre: "Recoleta",
    dpa: "13127",
    osm_relacion: 162984,
    lugar: { nombre: "Metro Cementerios", lat: -33.414, lng: -70.6436 },
  },
  {
    slug: "san_bernardo",
    nombre: "San Bernardo",
    dpa: "13401",
    osm_relacion: 660810,
    lugar: { nombre: "Metro Hospital El Pino", lat: -33.5829, lng: -70.6768 },
  },
  {
    slug: "san_joaquin",
    nombre: "San Joaquín",
    dpa: "13129",
    osm_relacion: 168055,
    lugar: { nombre: "Parque La Castrina", lat: -33.511, lng: -70.6296 },
  },
  {
    slug: "san_miguel",
    nombre: "San Miguel",
    dpa: "13130",
    osm_relacion: 168056,
    lugar: { nombre: "Metro San Miguel", lat: -33.4887, lng: -70.6511 },
  },
  {
    slug: "san_ramon",
    nombre: "San Ramón",
    dpa: "13131",
    osm_relacion: 191201,
    lugar: { nombre: "Metro San Ramón", lat: -33.5412, lng: -70.6431 },
  },
  {
    slug: "vitacura",
    nombre: "Vitacura",
    dpa: "13132",
    osm_relacion: 162990,
    lugar: { nombre: "Parque Bicentenario", lat: -33.4006, lng: -70.6025 },
  },
];
