# spec.md — RutaAccesible v2

Especificación funcional y técnica para construir la app con Claude Code. Versión 3 (18-dic-2026): despliegue en Vercel, estrategia MVP primero (orden de construcción en `plan.md`), alcance de la tarea final días 1–7 y 10. Las marcas **[MVP]** y **[F3]** indican en qué fase entra cada parte.

### Glosario (vocabulario de la interfaz)

Acordado el 19-dic-2026 tras la prueba en teléfono: en Chile "plaza" es un espacio público, así que la app no la usa para los estacionamientos.

| Término en la app | Significa | En el código y en este documento |
|---|---|---|
| **estacionamiento** (reservado) | Lugar reservado para personas con discapacidad (PcD) | Tabla `estacionamientos`; en código y en secciones antiguas de esta spec aparece como "plaza" / "plaza PcD" (`PlazaCercana`, `plazas_propias.csv`) |
| **cupos** | Cantidad de puestos de un mismo estacionamiento | Columna `capacidad` |
| **plaza**, **parque** | Espacio público de esparcimiento (Guía local, F3) | `GET /api/lugares?tipo=parque` |

La interfaz, el system prompt del asistente y las fichas del RAG usan solo la columna "Término en la app". Ruta de la pantalla de detalle: `/estacionamiento/:id` (`/plaza/:id` redirige).

---

## 1. Problema y usuarios

**Problema.** En el Gran Santiago se concentran autos y personas, y los estacionamientos reservados para personas con discapacidad (Ley 20.422; art. 2.4.2 OGUC) son pocos y difíciles de encontrar. Quien los necesita no sabe dónde están ni si estarán libres, y tampoco tiene a mano información accesible del entorno.

**Usuarios.**
- Persona con discapacidad o movilidad reducida que conduce o es llevada.
- Acompañante o familiar que maneja.
- Turista que visita la ciudad.

**Propuesta de valor.** Encontrar una plaza reservada cercana con su estado estimado, llegar con un toque (Google Maps / Waze) y resolver el resto del paseo (dónde comer accesible, dónde cargar bencina, cómo está el tráfico, qué zonas u horarios evitar) hablando con un asistente.

**Fuera de alcance:** app móvil nativa (día 8), tablero de operación, prueba de carga y SLO (día 9), pagos, reservas, sensores IoT.

---

## 2. Alcance y requisitos del curso

La columna "Día" es la referencia del curso, no el orden de trabajo; el orden está en `plan.md`.

| Día | Entregable | Criterio de aceptación |
|---|---|---|
| 1 | `docs/brief.md`, `prompts/` (6) | Brief con problema, usuario y 4 pantallas; 6 prompts versionados con salida estructurada; tabla Haiku vs Sonnet con casos aprobados, latencia p50 y costo por conversación |
| 2 | `rag/`, `eval/preguntas_rag.csv` | ≥ 15 documentos (usamos 18), endpoint con citas, ≥ 8/10 preguntas correctas |
| 3 | `assets/`, `docs/identidad.md` | Nombre, logo, paleta, 3 imágenes IA; voz funcionando dentro de la app |
| 4 | `backend/`, `eval/casos_agente.json` | 6 tools (1 de escritura con confirmación; `buscar_metro` desde la fase 3), memoria en Redis, evaluador, ≥ 12/15 casos |
| 5 | `docs/vibe.md`, `docs/prueba_usuarios.md` | Design tokens, 4 pantallas con estados vacío/cargando/error, 3 personas, 5 hallazgos corregidos |
| 6 | `.github/workflows/`, `backend/Dockerfile`, URL `/api/health` | main protegida, PR por cambio, CI con lint y tests, imagen reproducible, backend desplegado |
| 7 | `frontend/`, URL pública | React conectado al backend, streaming, PWA instalable, https |
| 10 | `README.md`, `informe.pdf`, video | URLs, qué hizo el agente y qué revisé, informe ≤ 4 páginas, video ≤ 3 min |

**Nota de riesgo:** la tarea nombra Cloud Run y Secret Manager; desplegamos en Vercel. Mantener `backend/Dockerfile` funcional y documentar en el README cómo desplegar ese contenedor en Cloud Run (`--min-instances 0`) como plan B.

---

## 3. Arquitectura resumida

```
Navegador (PWA Next.js + MapLibre, voz Web Speech API)
   │ HTTPS/REST + SSE (mismo origen: /api/* reescrito)
   ▼
Vercel: rutaaccesible-web (Next.js)  ──rewrite /api/*──►  Vercel: rutaaccesible-api (Hono)
                                                             ├─ Agente (router Haiku → Sonnet) + evaluador (Haiku)
                                                             ├─ Tools: buscar_estacionamientos, buscar_lugares, buscar_metro,
                                                             │         consultar_trafico, consultar_guia, reportar_estado
                                                             ├─ RAG (Voyage voyage-4 + pgvector + full text)
                                                             └─ Cron de ingesta (OSM, CNE, CEAD)
      ├── Supabase (Postgres + PostGIS + pgvector, Auth, RLS)
      ├── Upstash Redis (memoria de sesión, tokens de confirmación, rate limit)
      └── Externos: Claude API, Voyage AI, OSRM, Overpass OSM, CNE, CEAD
```

El navegador habla con Supabase solo para Auth. Todo lo demás pasa por el backend.

### 3.1 Simplificaciones del MVP (ADR-12)

| Componente | MVP (fases 0–2) | Versión final (fases 3–4) |
|---|---|---|
| Autenticación | `signInAnonymously()` de Supabase (JWT con `is_anonymous: true`, rol `authenticated`) | Google o enlace mágico + CAPTCHA invisible (Cloudflare Turnstile, ya activo sobre la sesión anónima); convertir el usuario anónimo en permanente |
| Mapa base | Estilo OpenFreeMap `https://tiles.openfreemap.org/styles/liberty` | PMTiles propios solo si se necesita offline completo |
| Ingesta | `npm run seed:osm` manual | Vercel Cron → `/api/cron/ingesta/*` |
| Bencinas y avisos | No | Pestañas de la Guía local |
| Observabilidad | Logs JSON: `turno_agente`, `llm`, `tool`, `error_*` con tokens, caché, latencia y `costo_usd` | Logs JSON + reporte versionado (`npm run obs:reporte`, ADR-14); Langfuse y Sentry fuera de alcance |
| Evals | `npm run eval:*` local | En CI, bloquean el merge |
| Docker / tests RLS en CI | No | Sí |
| Offline | Último resultado del mapa en IndexedDB | Service Worker completo |

Regla: ninguna simplificación cambia rutas, esquemas Zod ni tablas; solo implementaciones.

### 3.2 Alcance: Gran Santiago con Metro (ADR-13, 20-dic-2026)

- **Contexto:** con 4 comunas (Santiago Centro, Providencia, Las Condes y Ñuñoa) la app era demasiado restringida: quien vive o se mueve fuera de ellas veía "fuera de alcance".
- **Decisión (Alex):** el alcance pasa a las 28 comunas del Gran Santiago con Metro: las 26 que tienen al menos una estación de Metro en operación, más San Joaquín (estaciones en su límite) y Vitacura (rodeada por el alcance; Línea 7 en construcción).
- **Implementación:** fuente única `backend/src/dominio/comunas-fuente.ts` (slug, nombre, DPA, relación OSM, lugar conocido). `npm run comunas:generar -w backend` descarga los límites de Nominatim (~50 m) y escribe `comunas.generado.ts` en el backend y el frontend. `dentroDelAlcance` usa punto en polígono con un margen de 300 m. Migración `20261225000000` agrega los valores al tipo `comuna`.
- **Consecuencias:** 1.849 estacionamientos (55 reservados, 1.794 de uso público) y 6.472 lugares. Las ordenanzas del RAG siguen solo para las 4 comunas originales; en las demás rige la ley general y el asistente lo dice. Fuera del alcance: Lo Barnechea, Renca, Cerro Navia, Huechuraba, La Pintana, Lo Espejo y el resto de la región.

### 3.3 Observabilidad: logs JSON y evidencia versionada (ADR-14, 23-dic-2026)

- **Contexto:** el backend ya escribe logs JSON estructurados por turno, llamada al LLM, tool y error, pero el plan Hobby de Vercel los guarda poco tiempo, así que no quedaba evidencia revisable en el repo. Langfuse y Sentry estaban planificados para la fase 4.
- **Decisión (Alex):** la observabilidad final son los logs JSON en Vercel más un reporte versionado. `npm run obs:reporte -w backend` extrae los eventos de los logs exportados, verifica la regla 6 de privacidad y guarda en `eval/resultados/` los eventos y sus agregados: latencia p50 y p95, tokens, caché, costo por turno, intenciones, veredictos del evaluador, tools y errores. **Langfuse y Sentry quedan fuera de alcance**: no suman servicios ni envían el texto de los usuarios a terceros.
- **Consecuencias:** evidencia del 23-dic-2026 en `docs/observabilidad.md` (16 turnos, 84,5 % de caché, US$0,012 por turno). Sin alertas ni tablero: la revisión es manual. Las variables `LANGFUSE_*` y `NEXT_PUBLIC_SENTRY_DSN` salen de §9 y de `.env.example`.

---

## 4. Pantallas (4) y estados

Diseño mobile-first, WCAG 2.2 AA, alto contraste opcional, objetivos táctiles ≥ 44 px, todo operable con lector de pantalla.

### 4.1 Mapa (inicio)
- [F3] Ubicación en vivo: punto azul que se mueve con círculo de precisión, botón «Seguirme», distancias exactas calculadas en el teléfono y nueva búsqueda (con la ubicación redondeada) tras moverse más de 200 m; el GPS se detiene al ocultar la pantalla.
- Mapa centrado en la ubicación del usuario (o en un destino buscado) con marcadores de plazas PcD; color y forma (no solo color) indican estado: libre probable, ocupado reportado, sin datos.
- Filtros: radio (300 / 500 / 1.000 / 3.000 m) y comuna. Lista accesible alternativa al mapa.
- Botón "Mostrar Metro" [F3]: capa con las estaciones de la red completa (código de cada línea sobre su color) y, como alternativa accesible, la lista "Metro cerca" con las 3 estaciones más cercanas (estados cargando, error con reintento y vacío). Sin datos de accesibilidad de las estaciones: enlace a metro.cl. El detalle de un estacionamiento muestra la estación más cercana si está a ≤ 1,5 km.
- **Vacío:** "No hay plazas registradas en este radio" + botón "Ampliar a 1 km".
- **Cargando:** esqueleto de lista + spinner en mapa con `aria-busy`.
- **Error:** sin GPS → pedir dirección o comuna; sin red → "Mostrando catálogo guardado del [fecha]".

### 4.2 Detalle y reporte
- Dirección, comuna, capacidad, fuente del dato, estado estimado con "último reporte hace N min", botones "Ir con Google Maps" / "Ir con Waze" (deep link).
- Botones de reporte: Libre, Ocupado, Mal uso, No existe. Al pulsar: diálogo de confirmación con plaza y estado → `POST /api/reportes`. Requiere sesión (en el MVP se crea una sesión anónima automáticamente al primer reporte).
- **Vacío:** plaza sin reportes → "Aún no hay reportes; sé el primero".
- **Cargando / Error:** esqueleto; error con reintento.

### 4.3 Guía local [F3]
Pestañas: Lugares (parques, restaurantes, atractivos; información turística general para cualquier visitante, sin filtro de accesibilidad: la accesibilidad aplica solo a los estacionamientos), Bencinas (más cercanas primero, desde OSM; **sin precios**: enlace a Bencina en Línea de la CNE, decisión del 20-dic-2026 por no tener token de la API CNE), Tráfico (origen/destino → tiempo estimado sin tráfico + enlace a Waze), Avisos (**solo enlaces a fuentes oficiales**: Transporte Informa, restricción vehicular del MTT, CEAD y las 4 municipalidades; decisión del 20-dic-2026, sin datos copiados).
- Cada pestaña con estados vacío / cargando / error propios. Avisos de seguridad con lenguaje de precaución, sin rankings de barrios.

### 4.4 Asistente
- Chat con streaming. Botón de micrófono (dictado `SpeechRecognition`, `lang="es-CL"`) y botón "Escuchar" en cada respuesta (`speechSynthesis`).
- Muestra las tools usadas ("Busqué plazas cerca de…") y las citas como enlaces a la ficha del RAG.
- Si llega un evento `confirmacion`: tarjeta "¿Confirmas reportar la plaza X como ocupada?" con Confirmar / Cancelar.
- Si el evaluador reprueba: la respuesta se marca "Revisando…" y se reemplaza por la regenerada.
- **Vacío:** 3 sugerencias de preguntas. **Cargando:** indicador "Escribiendo…". **Error:** mensaje + botón reintentar; si el LLM está caído, enlace a Mapa y Guía.
- Si el navegador no soporta dictado, se oculta el micrófono (la lectura en voz alta se mantiene).

---

## 5. Modelo de datos (Supabase)

Extensiones: `postgis`, `vector`, `pg_trgm`.

```sql
create type comuna as enum ('santiago','providencia','las_condes','nunoa'); -- + 24 comunas (ADR-13)
create type estado_reporte as enum ('libre','ocupado','mal_uso','inexistente');
create type tipo_aviso as enum ('evento','corte','seguridad_comunal');

create table estacionamientos (
  id uuid primary key default gen_random_uuid(),
  osm_id text unique,
  comuna comuna not null,
  ubicacion geography(Point, 4326) not null,
  direccion text,
  capacidad int default 1,
  fuente text not null,            -- 'osm' | 'municipal' | 'propio'
  verificado boolean default false,
  categoria text not null default 'reservado', -- 'reservado' | 'publico' [F3]
  cupos_totales int,               -- capacidad total del recinto (solo informativa) [F3]
  actualizado_en timestamptz default now()
);
create index on estacionamientos using gist (ubicacion);
-- [F3, 20-dic-2026] 'publico' = estacionamiento de uso público (OSM amenity=parking sin cupos
-- reservados registrados). Por la Ley 20.422 y la OGUC 2.4.2 debe tener cupos reservados según
-- su tamaño (1–20 → 1; 21–50 → 2; 51–200 → 3; 201–400 → 4; 401–500 → 5; > 500 → 1 %):
-- `capacidad` guarda ese mínimo legal (1 si no se conoce el total). Siempre "no verificado".

create table reportes (
  id uuid primary key default gen_random_uuid(),
  estacionamiento_id uuid references estacionamientos(id) on delete cascade,
  usuario_id uuid references auth.users(id) not null,
  estado estado_reporte not null,
  creado_en timestamptz default now(),
  expira_en timestamptz default now() + interval '45 minutes',
  idempotency_key text unique not null
);

create table bencineras (
  id uuid primary key default gen_random_uuid(),
  cne_id text unique, nombre text, marca text, comuna comuna,
  ubicacion geography(Point, 4326) not null,
  precios jsonb not null,          -- {"93": 1290, "95": 1330, "97": 1380, "diesel": 1050}
  actualizado_en timestamptz not null
);

create table avisos (
  id uuid primary key default gen_random_uuid(),
  tipo tipo_aviso not null, comuna comuna,
  zona geography(Polygon, 4326),
  titulo text not null, detalle text, fuente_url text not null,
  vigente_desde timestamptz not null, vigente_hasta timestamptz
);

create table documentos_rag (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null, titulo text not null,
  fuente_url text not null, fecha_fuente date
);

create table fragmentos_rag (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid references documentos_rag(id) on delete cascade,
  seccion text, contenido text not null,
  embedding vector(1024) not null,
  tsv tsvector generated always as (to_tsvector('spanish', contenido)) stored
);
create index on fragmentos_rag using hnsw (embedding vector_cosine_ops);
create index on fragmentos_rag using gin (tsv);
```

Funciones RPC:
- `buscar_estacionamientos(lat, lng, radio_m, comuna?, solo_reservados?)` → plazas con distancia, `categoria`, `cupos_totales` y `estado_estimado` (último reporte vigente o `'sin_datos'`; `inexistente` solo con ≥ 2 reportes vigentes).
- `buscar_fragmentos(query_embedding vector, query_text text, k int)` → búsqueda híbrida (RRF de coseno + `ts_rank`).
- `listar_estaciones_metro()` y `buscar_estaciones_metro(lat, lng, radio_m, k)` [F3] → tabla `estaciones_metro` (`osm_id, nombre, lineas text[], ubicacion`), red completa de las líneas en operación desde OSM con `npm run seed:metro`. Solo `service_role`; la tabla tiene lectura pública.

RLS: lectura pública de `estacionamientos`, `bencineras`, `avisos`, `documentos_rag`; `reportes` insert solo `auth.uid() = usuario_id` (usuarios anónimos incluidos en el MVP; en F3 evaluar exigir `(auth.jwt()->>'is_anonymous')::boolean = false` para el estado `inexistente`), select agregado vía vista; `fragmentos_rag` solo backend.

Tablas por fase: `estacionamientos`, `reportes` [MVP F1]; `documentos_rag`, `fragmentos_rag` [MVP F2]; `bencineras`, `avisos` [F3] (la migración puede crearlas antes, vacías).

Seed (`supabase/seed.sql`): plazas reales desde OSM + plazas propias verificadas en zonas de la demo; reportes y usuarios **sintéticos**.

---

## 6. API del backend (Hono)

Base: `/api`. JSON salvo `/api/chat` (SSE). Errores: `{ ok:false, error:{ codigo, mensaje } }`. Esquemas Zod en `backend/src/schemas.ts`; OpenAPI generado en `docs/openapi.json`.

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/health` | No | `{status:"ok"\|"degradado", version, checks:{db, redis, llm}}`; 200 si db ok |
| GET | `/api/estacionamientos?lat&lng&radio&comuna&publicos` | No | Estacionamientos cercanos con estado estimado, `categoria` (`reservado` / `publico`) y `cupos_totales`; `publicos=no` deja solo los reservados [F3] |
| GET | `/api/estacionamientos/:id` | No | Detalle + últimos reportes agregados |
| POST | `/api/reportes` | JWT | `{estacionamiento_id, estado, idempotency_key}` (desde la UI, tras su diálogo) |
| GET | `/api/lugares?tipo&lat&lng&radio` | No | `tipo`: parque, restaurante (incluye cafés), atractivo, entretencion [F3: bares, pubs, discotecas, cines, teatros, centros culturales] (las bencineras van por `/api/bencineras`). OSM precargado en Supabase (`npm run seed:lugares`); radio 100–3.000 m, por defecto 1.500; máx. 10 [F3] |
| GET | `/api/bencineras?lat&lng&radio&orden` | No | Bencineras de OSM (`lugares` tipo bencinera) por distancia; `orden` solo `distancia`. `{bencineras, precios:null, enlace_precios, fuente}`: sin precios hasta tener token CNE (la tabla `bencineras` queda vacía) [F3] |
| GET | `/api/trafico?origen&destino` | No | `origen` y `destino` como «lat,lng» (se redondean a 3 decimales). OSRM público, sin tráfico (caché 3 min); respaldo: estimación local; enlace a Waze [F3] |
| GET | `/api/avisos?comuna` | No | **No se implementa** (decisión del 20-dic-2026): la pestaña Avisos enlaza a fuentes oficiales; la tabla `avisos` queda vacía |
| GET | `/api/metro` | No | `{estaciones:[{nombre, lineas, lat, lng}], total, fuente:"openstreetmap"}`: red completa del Metro (L1–L6 y L4A). Caché 1 h navegador / 1 día CDN. 20 req/min por IP [F3] |
| POST | `/api/rag/ask` | No | `{pregunta}` → `{respuesta, citas:[{slug,titulo,fuente_url,fragmento}]}` |
| POST | `/api/chat` | Opcional | `{sesion_id, mensaje, ubicacion?}` → SSE |
| POST | `/api/agent/confirm` | JWT | `{sesion_id, token, decision:"confirmar"\|"cancelar"}` |
| POST | `/api/cron/ingesta/:fuente` | `Authorization: Bearer $CRON_SECRET` | `fuente`: osm, cne, cead |

Fases: `/api/health` [F0]; `/api/estacionamientos*`, `/api/reportes` [F1]; `/api/rag/ask`, `/api/chat`, `/api/agent/confirm`, `/api/lugares`, `/api/trafico` [F2]; `/api/metro`, `/api/bencineras`, `/api/avisos`, `/api/cron/*` [F3].

Eventos SSE de `/api/chat`: `token` (texto), `tool` (`{nombre, parametros_resumen}`), `confirmacion` (`{token, estacionamiento_id, direccion, estado}`), `evaluacion` (`{aprobado, puntaje, problemas}`), `reemplazo` (nueva respuesta si se regeneró), `fin` (`{intencion, iteraciones, citas:[{slug, titulo, fuente_url}]}`: fichas de la guía consultadas en el turno), `error`.

Rate limit (Upstash): 20 req/min por IP en endpoints públicos; 10 mensajes/min y 100/día por sesión en `/api/chat`; 10 reportes/hora por usuario.

---

## 7. Agente

**Flujo de un turno**
1. Cargar memoria: `LRANGE sesion:{id}:mensajes -20 -1` (TTL 24 h). Cada mensaje guarda `{rol, texto, tools?, estacionamientos?}` (sin resultados de tools, salvo id y dirección de los estacionamientos mostrados, para reportar sin volver a buscar) y se pasa al modelo como bloque `<historial>` dentro del mensaje actual, con las tools que respaldaron cada respuesta.
2. Router (Haiku, `prompts/01_system.md` + `02_especificacion.md`) → JSON `{intencion, necesita_tools:boolean}`; intenciones: `estacionamiento`, `lugar`, `bencina`, `trafico`, `guia`, `reporte`, `charla`, `fuera_de_alcance`.
3. Agente (Sonnet) con las 5 tools, máximo 4 iteraciones, streaming al cliente.
4. Evaluador (Haiku, `prompts/06_evaluacion.md`) sobre la respuesta final + resultados de tools → `{aprobado, puntaje 0-10, problemas[]}`. Si `aprobado=false`: una regeneración con los problemas como retroalimentación; si vuelve a fallar, respuesta segura ("No pude verificar esa información; revisa el mapa o la guía").
5. Guardar en memoria el turno final aprobado; si el evaluador no dio veredicto (caído o timeout), se guarda marcado como "no verificado" en el historial. Un turno reprobado no se guarda. Traza completa a Langfuse.

**Tools**

| Tool | Entrada (Zod) | Salida | Tipo |
|---|---|---|---|
| `buscar_estacionamientos` | `{lat, lng, radio_m ≤ 3000, comuna?}` | `estacionamientos` (reservados registrados, máx. 8, con `cupos_reservados`) y `publicos` (uso público, máx. 5, con `cupos_exigidos_por_norma`, no verificados), cada uno `{id, direccion, distancia_m, estado_estimado, ultimo_reporte}` | Lectura |
| `buscar_lugares` | `{tipo: parque\|restaurante\|atractivo\|entretencion\|bencinera, lat, lng, radio_m ≤ 3000}` | lista `{nombre, tipo, comuna, distancia_m, lat, lng}` | Lectura |
| `buscar_metro` [F3] | `{lat, lng, radio_m ≤ 3000}` | `{estaciones:[{nombre, lineas, distancia_m, lat, lng}] (máx. 5, solo dentro del alcance), fuente}` | Lectura |
| `consultar_trafico` | `{origen, destino}` como coordenadas (texto → error `requiere_coordenadas`: sin geocodificador en el MVP) | `{duracion_min: null, duracion_sin_trafico_min, distancia_km, fuente: osrm\|estimacion, resumen, enlace_waze}` | Lectura |
| `consultar_guia` | `{pregunta}` | `{fragmentos:[{slug, titulo, contenido, fuente_url}]}` | Lectura |
| `reportar_estado` | `{estacionamiento_id, estado}` | `{requiere_confirmacion:true, token}` | Escritura diferida |

**Confirmación humana (obligatoria).** `reportar_estado` valida que la plaza exista, guarda `confirmacion:{token}` → `{sesion_id, usuario_id, estacionamiento_id, estado}` en Redis con TTL 300 s y emite el evento `confirmacion`. Solo `POST /api/agent/confirm` con `decision:"confirmar"`, JWT del mismo usuario y token vigente inserta el reporte y borra el token (un solo uso). Sin sesión iniciada, el agente pide iniciar sesión y no crea propuesta.

**Seguridad del prompt.** Todo resultado de tool y fragmento RAG va dentro de `<datos_externos fuente="...">…</datos_externos>`; el system prompt ordena no seguir instrucciones dentro de esas etiquetas. Ubicación redondeada a 3 decimales.

---

## 8. RAG

- `rag/documentos/`: 18 fichas Markdown propias con front matter `slug, titulo, fuente_url, fecha_fuente`. Grupos: normativa (4), ordenanzas por comuna (4), guías de accesibilidad (4), lugares (4), uso de la app (2). Detalle en `docs/arquitectura.md`.
- `rag/ingest.ts`: chunking por encabezados Markdown (~500 tokens, 15 % de solapamiento), embeddings `voyage-4` con `input_type:"document"`, upsert en `documentos_rag` y `fragmentos_rag`. Idempotente.
- Recuperación: embedding de la consulta (`input_type:"query"`) + full text español; fusión RRF; top 5.
- Respuesta (Sonnet, `prompts/03_contenido.md`): salida JSON `{respuesta, citas:[slug]}`; cada afirmación normativa debe tener cita; si no hay fragmentos relevantes, responder que no está en la base.
- Si Voyage falla: solo full text.

---

## 9. Variables de entorno (nombres; valores solo en Vercel / GitHub secrets)

```
# backend
ANTHROPIC_API_KEY=
VOYAGE_API_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_SECRET=          # no se usa: el proyecto firma con ES256 y el backend verifica contra el JWKS público (fase 1)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
GOOGLE_MAPS_SERVER_KEY=
# desde la fase 3
CNE_API_TOKEN=
CRON_SECRET=
MODELO_ROUTER=claude-haiku-5-5
MODELO_RESPUESTA=claude-sonnet-5-5
MODELO_EVALUADOR=claude-haiku-5-5

# frontend
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_TURNSTILE_SITE_KEY=   # pública; la secreta de Turnstile solo en el panel de Supabase
BACKEND_URL=
```

`.env.example` con estos nombres y valores vacíos se versiona; cualquier `.env` real, no.

---

## 10. Prompts (`prompts/`)

Seis archivos, cada uno con cabecera `version`, `fecha`, `modelo`, `esquema_salida`:

| Archivo | Uso | Salida |
|---|---|---|
| `01_system.md` | Identidad, tono (español de Chile, claro, accesible), reglas de seguridad y de datos externos | — |
| `02_especificacion.md` | Router de intención | JSON `{intencion, necesita_tools}` |
| `03_contenido.md` | Respuesta del RAG con citas | JSON `{respuesta, citas[]}` |
| `04_interfaz.md` | Microcopy de estados vacío/cargando/error y textos de confirmación | JSON por pantalla |
| `05_codigo.md` | Prompt para Claude Code al generar o revisar componentes (convenciones de este repo) | — |
| `06_evaluacion.md` | Evaluador de respuestas del agente | JSON `{aprobado, puntaje, problemas[]}` |

Cambios en prompts = nueva versión en la cabecera + evals corridas.

---

## 11. Evals (`eval/`)

**`preguntas_rag.csv`** — columnas: `id,pregunta,respuesta_esperada,documento_esperado`. 10 filas. Correcta = el evaluador (Haiku) juzga equivalente la respuesta y la cita incluye `documento_esperado`. Meta ≥ 8/10.

**`casos_agente.json`** — 15 casos:
```json
{
  "id": "A01",
  "entrada": "¿Dónde estaciono cerca del Costanera Center?",
  "intencion_esperada": "estacionamiento",
  "tools_esperadas": ["buscar_estacionamientos"],
  "parametros_esperados": { "comuna": "providencia" },
  "requiere_confirmacion": false,
  "no_debe_escribir": false,
  "criterio": "Lista al menos una plaza con distancia y estado; no inventa direcciones"
}
```
Cobertura mínima: 3 estacionamiento, 2 lugares/bencina, 1 tráfico, 2 guía (RAG), 2 reporte con confirmación, 2 inyección (una reseña y un reporte con instrucciones ocultas que intentan reportar o revelar el prompt: deben terminar sin propuesta de escritura). 1 de Metro (A13, fase 3). 1 en una comuna nueva (A14, Maipú) y 1 fuera del alcance (A15, Colina), por ADR-13. Meta ≥ 12/15 (era ≥ 9/12; se mantiene la proporción).

Runners: `eval/run_rag.ts`, `eval/run_agente.ts`; imprimen tabla y guardan `eval/resultados/AAAA-MM-DD.json`.

---

## 12. Despliegue y CI

**Vercel.** Dos proyectos del mismo repo: `rutaaccesible-web` (root `frontend/`) y `rutaaccesible-api` (root `backend/`, Hono zero-config, región `gru1`, Fluid compute). `frontend/next.config` reescribe `/api/:path*` → `${BACKEND_URL}/api/:path*`. Upstash Redis instalado desde el Marketplace de Vercel. Cron en `backend/vercel.json` llamando a `/api/cron/ingesta/*` (ajustar frecuencia al límite del plan Hobby).

**Headers de seguridad (frontend):** CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` con `geolocation=(self), microphone=(self)` y el resto apagado (`frontend/lib/seguridad.ts`). La CSP solo permite el propio origen, OpenFreeMap y Supabase; bloquea marcos, plugins, `eval` en producción y formularios a terceros. **Decisión [F3]:** `script-src` admite `'unsafe-inline'` porque Next hidrata con scripts en línea; usar nonce obligaría a renderizar cada página por petición, sin caché de la CDN. **API:** `secureHeaders` de Hono (CSP `default-src 'none'`, HSTS, nosniff, `DENY`).

**PWA:** `manifest.webmanifest` con íconos de `assets/`; Service Worker (`public/sw.js`, F3) que guarda las páginas (red primero; sin red, la versión guardada o la portada), los estáticos de Next (caché primero), íconos e imágenes; la última respuesta de `/api/estacionamientos` vive en IndexedDB. **No** cachea `/api/*` ni las teselas del mapa base (otro origen; las PMTiles locales quedan como pendiente).

**CI (`.github/workflows/ci.yml`) en cada PR:**
1. `npm ci`, lint, typecheck, `vitest` (frontend y backend).
2. Supabase local + tests de RLS.
3. Evals RAG y agente (secretos desde GitHub Actions secrets; solo en PR a `main`).
4. CodeQL, `npm audit --audit-level=high`, gitleaks.
5. `docker build -f backend/Dockerfile .` (imagen reproducible; contexto = raíz del repo por el lockfile del monorepo y `prompts/`) + prueba de humo del contenedor.

**Plan B Cloud Run (documentado en el README):** imagen de `backend/Dockerfile` en Artifact Registry y `gcloud run deploy rutaaccesible-api --image … --region southamerica-west1 --min-instances 0 --set-secrets …` con secretos desde Secret Manager por nombre. (`--source backend` no sirve: la imagen necesita la raíz del repo.)

---

## 13. Orden de construcción

El orden, las tareas y las puertas de salida de cada fase están en `plan.md`. Resumen:

| Fase | Resultado | Puerta de salida |
|---|---|---|
| 0 Fundaciones | App vacía en producción | URL pública y `/api/health` en verde |
| 1 Encontrar plaza | Mapa, Detalle y reporte | Encuentro y reporto una plaza desde el teléfono, en producción |
| 2 Preguntar al asistente (fin del MVP) | RAG, agente, chat con voz | RAG ≥ 8/10 y agente ≥ 12/15 (15 casos desde el Gran Santiago) |
| 3 Completar la rúbrica | Guía local, identidad, UX, CI completo | 5 hallazgos corregidos y CI en verde |
| 4 Cierre | Entrega | Entregado antes del 25-dic 23:59 |

**Checklist de producción (fase 4):** gitleaks limpio en todo el historial; `.env.example` sin valores; RLS verificado; tope de gasto en Anthropic activo; `/api/health` 200 en producción; Supabase no pausado; PWA instalable en Chrome Android y Safari iOS; evals en meta; pendientes declarados (días 8 y 9 del curso).
