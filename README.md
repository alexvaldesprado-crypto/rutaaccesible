# RutaAccesible

PWA que muestra los estacionamientos reservados para personas con discapacidad y movilidad reducida en **las 28 comunas del Gran Santiago con Metro**, con su estado estimado, una guía local (lugares, bencinas, tráfico y avisos), las estaciones de Metro y un asistente con voz que responde con citas.

Tarea final del Certificado AI Context & Vibe Engineering 2026 (UAI × XeraX).

**Autores:** Grupo 1 · Integrantes: Alejandro Valenzuela Guerrero, Claudio Gonzalez Navarro, Alex Valdés Prado.

![Mujer en silla de ruedas consulta la app junto a su auto en un estacionamiento reservado.](assets/ia-1-silla-ruedas.jpeg)

Identidad visual: [`docs/identidad.md`](docs/identidad.md) · Design tokens y estados: [`docs/vibe.md`](docs/vibe.md).

## URLs de producción

| Servicio        | URL                                             |
| --------------- | ----------------------------------------------- |
| App (PWA)       | https://rutaaccesible-web.vercel.app            |
| API             | https://rutaaccesible-api.vercel.app            |
| Salud de la API | https://rutaaccesible-api.vercel.app/api/health |

`/api/health` responde `{status, version, checks:{db, redis, llm}}`: HTTP 200 si la base está disponible y 503 si no. `status` es `"ok"` solo cuando los tres checks están ok; si no, `"degradado"`.

## Entrega

| Documento                                | Ubicación                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Informe (4 páginas)                      | [`informe.pdf`](informe.pdf)                                                                     |
| Documento técnico (9 páginas)            | [`docs/documento_tecnico.pdf`](docs/documento_tecnico.pdf)                                       |
| Video (≤ 3 min)                          | Se envía por correo al evaluador (no se publica en el repo).                                     |
| Arquitectura y ADRs                      | [`docs/arquitectura.md`](docs/arquitectura.md) y [`spec.md`](spec.md) (ADR-12 y ADR-13)          |
| Prueba con usuarios                      | [`docs/prueba_usuarios.md`](docs/prueba_usuarios.md)                                             |
| Checklist de producción                  | [`docs/checklist_produccion.md`](docs/checklist_produccion.md)                                   |
| Observabilidad (evidencia de producción) | [`docs/observabilidad.md`](docs/observabilidad.md) y `eval/resultados/observabilidad-*` (ADR-14) |

## Estado

**Fase 0 (Fundaciones) cerrada el 18-dic-2026.**

**Fase 1 (Encontrar plaza) cerrada el 19-dic-2026.** En producción: mapa con estacionamientos PcD de OSM, filtros, lista accesible, catálogo guardado sin red, detalle con navegación a Google Maps / Waze y reporte con confirmación y sesión anónima. Puerta de salida probada desde un teléfono real (en Maipú, eligiendo Ñuñoa). El avance por fases está en [`plan.md`](plan.md).

**Fase 2 (Preguntar al asistente) cerrada el 20-dic-2026: MVP listo.** En producción: pantalla Asistente con respuesta en streaming, tools visibles, citas de la guía, evaluador que reemplaza respuestas dudosas, reportes con tarjeta de confirmación y voz (dictado y lectura). Evals contra la base de producción: RAG 10/10 (meta ≥ 8) y agente 10/12 (meta ≥ 9). Los dos casos fallidos eran de reporte y estaban ubicados junto a datos que solo existen en local; reubicados junto a estacionamientos reales, pasan en producción. Comparación Haiku vs Sonnet en [`docs/brief.md`](docs/brief.md): se mantiene Sonnet. Puerta de salida probada por voz desde un teléfono real: dictado → búsqueda en Ñuñoa → reporte confirmado y verificado en producción. El primer intento falló porque el evaluador se truncaba (corregido en #39).

**Fase 3 (Completar la rúbrica), 20-dic-2026: todo en producción. La prueba con 3 personas terminó el 23-dic-2026.**

- **Guía local:** lugares, entretención, bencinas, tráfico y avisos.
- **Metro:** red completa en el mapa, en el detalle y en el agente.
- **Gran Santiago con Metro (20-dic-2026):** de 4 a 28 comunas (ADR-13 en `spec.md`): 1.849 estacionamientos (55 reservados y 1.794 de uso público, con los cupos que exige la Ley 20.422) y 6.472 lugares.
- **Identidad visual** y **cabeceras de seguridad** con Service Worker completo.
- **Dockerfile:** construido en CI.
- **Tests y evals en CI:** tests de RLS en cada PR; evals con la etiqueta `evals` (en CI: RAG 10/10 y agente 13/15).
- **Checklist de producción:** [`docs/checklist_produccion.md`](docs/checklist_produccion.md).

**Fase 4 (Cierre), 20 y 21-dic-2026:**

- **Ubicación en vivo** con punto azul y «Seguirme»; botón «Usar mi ubicación» para reintentar.
- **Aviso de versión nueva** para que la PWA instalada no quede en una versión antigua.
- **Alcance:** de 4 a 28 comunas del Gran Santiago con Metro (ADR-13).
- **CAPTCHA invisible** (Cloudflare Turnstile) antes de la sesión anónima, activo en producción.
- **Avisos de privacidad** (hallazgo H1 de la prueba con usuarios, 21-dic-2026): aviso una sola vez antes del permiso de ubicación y del primer dictado, línea en el chat (Anthropic, 24 h) y página [`/privacidad`](https://rutaaccesible-web.vercel.app/privacidad).
- **Informe** y **documento técnico** en PDF.

| Fase                     | Resultado                              | Estado                                          |
| ------------------------ | -------------------------------------- | ----------------------------------------------- |
| 0 Fundaciones            | App vacía en producción                | ✅                                              |
| 1 Encontrar plaza        | Mapa, detalle y reporte                | ✅                                              |
| 2 Preguntar al asistente | RAG, agente y voz (**MVP**)            | ✅                                              |
| 3 Completar la rúbrica   | Guía local, identidad, UX, CI completo | ✅ salvo la prueba (1 de 5 hallazgos)           |
| 4 Cierre                 | Entrega                                | ✅ checklist cerrado y video enviado por correo |

## API

| Método | Ruta                                                  | Descripción                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`                                         | Estado de db, redis y llm                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/api/estacionamientos?lat&lng&radio&comuna&publicos` | Plazas PcD cercanas con estado estimado (radio 1–3.000 m, por defecto 500; solo las 28 comunas del alcance). 20 req/min por IP. Cada uno trae `categoria` (`reservado` o `publico`, este último no verificado) y `cupos_totales`; `publicos=no` deja solo los reservados                                                                                                                                                     |
| GET    | `/api/estacionamientos/:id`                           | Detalle con resumen de reportes vigentes (sin datos de usuarios). 20 req/min por IP                                                                                                                                                                                                                                                                                                                                          |
| GET    | `/api/metro`                                          | Red completa del Metro de Santiago (L1–L6 y L4A): nombre, líneas y ubicación de cada estación, desde OpenStreetMap. Caché de 1 día en la CDN. 20 req/min por IP                                                                                                                                                                                                                                                              |
| GET    | `/api/lugares?tipo&lat&lng&radio`                     | Guía local: parques, restaurantes y cafés, atractivos o entretención (bares, pubs, discotecas, cines, teatros, centros culturales) de OpenStreetMap por distancia (radio 100–3.000 m, por defecto 1.500; máx. 10). 20 req/min por IP                                                                                                                                                                                         |
| GET    | `/api/bencineras?lat&lng&radio`                       | Bencineras de OpenStreetMap por distancia, sin precios (`precios: null`) y con `enlace_precios` a Bencina en Línea. 20 req/min por IP                                                                                                                                                                                                                                                                                        |
| GET    | `/api/trafico?origen&destino`                         | `origen` y `destino` como «lat,lng»: tiempo sin tráfico (OSRM o estimación local) y enlace a Waze. 20 req/min por IP                                                                                                                                                                                                                                                                                                         |
| POST   | `/api/reportes`                                       | `Authorization: Bearer <JWT de Supabase>`; cuerpo `{estacionamiento_id, estado, idempotency_key}`. 201 creado, 200 reintento con la misma clave. 10/hora por usuario                                                                                                                                                                                                                                                         |
| POST   | `/api/rag/ask`                                        | Cuerpo `{pregunta}` (3–500 caracteres) → `{respuesta, citas:[{slug, titulo, fuente_url, fragmento}]}`. Búsqueda híbrida en las 18 fichas + respuesta de Sonnet con citas; si Voyage falla, solo texto. 20 req/min por IP                                                                                                                                                                                                     |
| POST   | `/api/chat`                                           | Cuerpo `{sesion_id (uuid), mensaje (1–1.000), ubicacion?}`; JWT opcional (sin él no se pueden proponer reportes). Respuesta SSE: `token`, `tool`, `confirmacion`, `evaluacion` (veredicto del evaluador Haiku), `reemplazo` (respuesta regenerada o segura que sustituye a la transmitida), `fin` (con `citas` de la guía), `error`. Router Haiku + Sonnet con 6 tools (máx. 4 iteraciones). 10 msg/min y 100/día por sesión |
| POST   | `/api/agent/confirm`                                  | Requiere JWT. Cuerpo `{sesion_id, token, decision: confirmar\|cancelar}`. Único punto donde una propuesta del agente se vuelve reporte; token de un uso (TTL 5 min), del mismo usuario y sesión                                                                                                                                                                                                                              |

Errores: `{ ok: false, error: { codigo, mensaje } }` con `parametros_invalidos` (400), `fuera_de_alcance` (400), `no_autenticado` (401), `no_encontrado` (404), `conflicto` (409, misma `idempotency_key` con otro contenido), `prohibido` (403, propuesta de otro usuario o sesión), `propuesta_vencida` (410), `rechazado` (422, el modelo rechazó la pregunta por seguridad), `demasiadas_solicitudes` (429, con `Retry-After`) y `servicio_no_disponible` (503).

## Arquitectura

```
Navegador (PWA Next.js)
   │ HTTPS, mismo origen: /api/* reescrito
   ▼
Vercel rutaaccesible-web (Next.js) ──► Vercel rutaaccesible-api (Hono, gru1)
                                          ├── Supabase (Postgres + PostGIS + pgvector, sa-east-1)
                                          ├── Upstash Redis
                                          ├── Claude API (Haiku 5.5 y Sonnet 5.5), Voyage AI
                                          └── OSRM (tiempos de viaje)
Navegador ──► Cloudflare Turnstile (CAPTCHA) · OpenFreeMap (mapa base) · Google Maps / Waze (deep links)
Scripts manuales ──► Overpass / Nominatim (OpenStreetMap)
```

Detalle y decisiones (ADRs) en [`docs/arquitectura.md`](docs/arquitectura.md); especificación en [`spec.md`](spec.md).

### Por qué hay dos despliegues (web y API)

Hay **una sola interfaz**, la web. La API es el servidor que trabaja detrás y no tiene pantallas.

| Despliegue          | Qué es                  | Qué hace                                                                                                 |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `rutaaccesible-web` | Frontend (Next.js, PWA) | Lo que ve la persona: mapa, chat, voz y botones                                                          |
| `rutaaccesible-api` | Backend (Hono)          | Busca estacionamientos, ejecuta el agente, llama a Claude y consulta la base; responde datos, no páginas |

La persona usa solo la dirección web: cuando la app pide algo a `/api/*`, el frontend lo reenvía al backend ([`frontend/lib/rewrites.ts`](frontend/lib/rewrites.ts)). El navegador ve un solo origen y no hace falta CORS.

Están separados (ADR-04 y ADR-08) por estas razones:

- **Estructura del curso:** pide las carpetas `frontend/` y `backend/`; cada una se despliega como un proyecto de Vercel desde este repositorio.
- **Portabilidad:** la API también corre en un contenedor (`backend/Dockerfile`), sin tocar la web.
- **Seguridad:** las claves privadas (Anthropic, `service_role` de Supabase) se usan solo en el backend y nunca llegan al navegador.
- **Reutilización:** otra interfaz, como una app móvil, podría usar la misma API.

Next.js permitiría incluir la API en el mismo proyecto, con un solo despliegue. Separarlos es una decisión de diseño; su costo es configurar dos proyectos en Vercel.

## Stack

TypeScript estricto · Node 26 · Next.js 16 (App Router) + Tailwind 4 · Hono 5 en Vercel Functions · Supabase · Upstash Redis · Zod · Vitest · ESLint + Prettier · GitHub Actions + gitleaks.

## Estructura

```
prompts/    6 prompts versionados (cabecera YAML con version, fecha, modelo, esquema_salida)
rag/        18 fichas del RAG e ingesta
backend/    API Hono: src/index.ts (Vercel), src/node.ts (Node/Docker), /api/health
frontend/   PWA Next.js: manifest, Service Worker, rewrite /api/*
mobile/     fuera de alcance (ver mobile/README.md)
docs/       brief, arquitectura, identidad, vibe, prueba con usuarios, checklist, informe y documento técnico
eval/       evals del RAG (10 preguntas) y del agente (15 casos), con copia de datos de OSM
assets/     logo, paleta e imágenes generadas con IA
supabase/   migraciones, seed.sql y configuración local
```

## Cómo correrlo en local

Requisitos: Node 26 (`.nvmrc`), npm y Docker (para Supabase local).

```bash
npm install                     # instala frontend y backend (npm workspaces)
cp .env.example .env            # completa los valores que necesites; .env nunca se versiona
npx supabase start              # Postgres local con la migración aplicada
npm run dev -w backend          # API en http://localhost:8787
npm run dev -w frontend         # PWA en http://localhost:3000 (usa BACKEND_URL=http://localhost:8787)
```

Calidad:

```bash
npm run lint && npm run typecheck && npm test
```

Sin variables de entorno, `/api/health` responde 503 con los checks en `no_configurado`.

Datos (con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` del destino):

```bash
npm run seed:osm                # estacionamientos desde OpenStreetMap: reservados + de uso público (Ley 20.422)
npm run seed:lugares            # parques, restaurantes y cafés, atractivos, entretención y bencineras desde OpenStreetMap
npm run seed:lugares -- --comuna nunoa   # reintenta una comuna (Overpass falla a ratos)
npm run rag:ingest              # indexa las 18 fichas del RAG
npm run eval:rag                # 10 preguntas del RAG, meta ≥ 8/10 (usa Claude: cuesta)
npm run seed:metro              # estaciones del Metro desde OSM (también antes de las evals: A13)
npm run identidad -w frontend    # íconos de la PWA, favicon e imágenes WebP desde assets/
npm run seed:osm                # antes de las evals en local: A09 y A10 usan estacionamientos reales de OSM
npm run eval:agente             # 15 casos del agente, meta ≥ 12/15 (~US$0,15; -- --caso A09 para uno)
MODELO_RESPUESTA=claude-haiku-5-5 npm run eval:agente   # misma eval con otro modelo de respuesta
eval/datos/cargar.sh "postgresql://postgres:postgres@127.0.0.1:54322/postgres"   # en vez de los seeds: copia de OSM
```

## Variables de entorno

Los nombres están en [`.env.example`](.env.example) (sin valores) y en `spec.md` §9. Los valores viven solo en Vercel, GitHub Actions secrets o un `.env` local ignorado por git.

| Proyecto Vercel     | Variables cargadas                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rutaaccesible-api` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`                                                                                         |
| `rutaaccesible-web` | `BACKEND_URL` (debe existir **al momento del build**: Next.js calcula los rewrites en el build); `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clave _publishable_, pública por diseño; se incrustan en el build) |

## Despliegue

- Dos proyectos de Vercel conectados a este repo: `rutaaccesible-web` (raíz `frontend/`) y `rutaaccesible-api` (raíz `backend/`, región `gru1`). Cada merge a `main` despliega producción y cada PR genera un preview.
- Cada workspace declara sus propias dependencias de build, porque Vercel instala solo la carpeta raíz del proyecto.
- La entrada de la API en Vercel es `backend/src/index.ts`: Vercel busca `app.ts`, `index.ts` y `server.ts` en ese orden y exige que la entrada importe `hono`.
- Migraciones: `npx supabase db push --remote` contra el proyecto vinculado.
- **Build de Vercel sin modo estricto:** Vercel compila el backend sin `tsconfig.base.json`, así que `!r.ok` no estrecha uniones; se usa `r.ok === false`. Antes de subir: `npx tsc -p backend/tsconfig.json --strict false --exactOptionalPropertyTypes false --ignoreDeprecations 6.0`.
- **Plan B (contenedor):** ver la sección siguiente.

## Plan B: el backend en un contenedor (Cloud Run)

`backend/Dockerfile` empaqueta la misma API con `@hono/node-server` (Node 26), en tres etapas: compila TypeScript, instala solo dependencias de producción y arma una imagen final que corre como usuario `node`, con `HEALTHCHECK` sobre `/api/health`. CI la construye en cada PR y comprueba que arranca, responde y no trae ningún `.env`.

Se construye **desde la raíz** del repo, porque necesita el `package-lock.json` del monorepo y la carpeta `prompts/`:

```bash
npm run docker:build             # = docker build -f backend/Dockerfile -t rutaaccesible-api .
docker run --rm -p 8080:8080 --env-file .env rutaaccesible-api   # local: http://localhost:8080/api/health
```

Despliegue en Cloud Run (región Santiago, `--min-instances 0`). Los secretos van en Secret Manager y se pasan **por nombre**; no se escriben en comandos ni en la imagen:

```bash
PROYECTO=<id-del-proyecto-gcp>
REPO=southamerica-west1-docker.pkg.dev/$PROYECTO/rutaaccesible
docker build -f backend/Dockerfile -t $REPO/api:$(git rev-parse --short HEAD) --build-arg GIT_SHA=$(git rev-parse HEAD) .
docker push $REPO/api:$(git rev-parse --short HEAD)
gcloud run deploy rutaaccesible-api --image $REPO/api:$(git rev-parse --short HEAD) \
  --region southamerica-west1 --min-instances 0 --max-instances 3 --allow-unauthenticated \
  --set-secrets ANTHROPIC_API_KEY=anthropic-api-key:latest,VOYAGE_API_KEY=voyage-api-key:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest,UPSTASH_REDIS_REST_TOKEN=upstash-redis-rest-token:latest \
  --set-env-vars SUPABASE_URL=<url-del-proyecto-supabase>,UPSTASH_REDIS_REST_URL=<url-rest-de-upstash>
```

- Cada secreto se crea una vez con `gcloud secrets create <nombre> --data-file=-`, leyendo desde la entrada estándar, para que no quede en el historial de la shell. La cuenta de servicio de Cloud Run necesita `roles/secretmanager.secretAccessor`.
- **Upstash es obligatorio fuera de Vercel con más de una instancia.** Sin él, los tokens de confirmación de reportes viven en la memoria de cada instancia y una confirmación puede caer en otra.
- Para que la web use este backend: `BACKEND_URL=<url de Cloud Run>` en el proyecto `rutaaccesible-web` y volver a desplegar.
- No se desplegó en Cloud Run: la producción corre en Vercel (ADR-08). La imagen se probó en local contra Supabase (health, estacionamientos, Metro y un turno del asistente).

## Flujo de trabajo

- `main` protegida: PR obligatorio, CI (**Lint, tipos y tests** + **Gitleaks**) en verde y rama al día, sin force push.
- CI en cada PR: lint, tipos y tests; **Base de datos (RLS y RPC)**: `npm run test:db` sobre un Supabase local en el runner; imagen Docker; gitleaks.
- **Evals en CI** (`.github/workflows/evals.yml`): corren solo cuando el PR tiene la etiqueta `evals` (~US$0,25 por corrida; para repetirlas, quitar y volver a poner la etiqueta). Usan un Supabase local con la copia de OSM de `eval/datos/` (no la base de producción) y los secretos `ANTHROPIC_API_KEY` y `VOYAGE_API_KEY`. Fallan si `eval:agente` < 12/15 o `eval:rag` < 8/10. Se ponen en los PR que tocan el agente, los prompts o el RAG.
- Una rama y un PR por cambio, con prefijo de fase (`f0-…`, `f1-…`); commits en español con Conventional Commits.

## Qué hizo el agente y qué revisé

Claude Code (Opus 5.5) propuso el plan de PRs de la fase 0 y, con mi OK, escribió el código, los tests, las migraciones, los prompts v0.1 y el brief; abrió cada PR con su descripción y diagnosticó los fallos del primer despliegue en Vercel leyendo los logs. También creó el proyecto de Supabase en São Paulo, aplicó la migración y cargó las variables de Supabase en Vercel cuando se lo pedí.

En la fase 1, también con mi OK por PR: RPC de búsqueda con estado estimado, ingesta OSM y CSV de plazas propias, endpoints de lectura y de reportes (JWT verificado contra el JWKS de Supabase, idempotencia, rate limit en Upstash), pantallas Mapa y Detalle; verificó cada merge en producción con curl y Chrome headless, y encontró y corrigió en producción un rate limit que contaba doble (#17).

Yo revisé y fusioné cada PR, hice las pruebas de las fases 1 y 2 desde mi teléfono (la de la fase 2, por voz, destapó el bug del evaluador), detecté que «plaza» confundía estacionamientos con espacios públicos y decidí que las plazas propias no eran necesarias, decidí hacer público el repo para proteger `main`, cambié el proyecto a Node 26 y creé los proyectos de Vercel.

En la fase 2, con mi OK por PR: el agente redactó las 18 fichas del RAG con fuentes públicas, la ingesta con Voyage y la búsqueda híbrida, las 5 tools, el agente con SSE, memoria y confirmación de reportes, el evaluador con regeneración, el prompt caching (−65 % de costo por conversación), la pantalla Asistente con voz y la comparación Haiku vs Sonnet. Corrió las evals en cada PR que tocaba el agente, el RAG o los prompts, y encontró y corrigió en las evals fallas del juez y casos mal diseñados (las correcciones se explican en cada PR).

En la fase 2 yo decidí usar OpenStreetMap precargado para los lugares en vez de Google Places, y OSRM con una estimación local para los tiempos de viaje. También decidí que la accesibilidad aplica solo a los estacionamientos, que un rechazo por seguridad no se reintenta y que el Metro se agrega en la fase 3. Subí los límites de gasto de Anthropic cuando se agotaron.

En la fase 3, con mi OK por PR, el agente hizo lo siguiente:

- **Producto:**
  - el Metro;
  - la Guía local y la pestaña Entretención;
  - los estacionamientos de uso público, con el cálculo de la Ley 20.422 / OGUC 2.4.2.
- **Plataforma:**
  - el Dockerfile y su job de CI;
  - las cabeceras de seguridad (CSP, HSTS) y el Service Worker v2, verificado en Chrome sin interfaz con 0 violaciones de CSP;
  - el job de tests de RLS y el workflow de evals con Supabase local y una copia de los datos de OSM.
- **Identidad y documentos:** la identidad visual a partir de mis imágenes, el guion de la prueba con usuarios y el checklist de producción.
- **Producción:**
  - aplicó las migraciones y cargó los datos, siempre después de mi aprobación;
  - verificó cada merge con `curl`, la CLI de Supabase y Chrome;
  - cargó en GitHub los 2 secretos de las evals desde mi `.env`, cuando se lo pedí.

En la fase 3 decidí lo siguiente:

- **Datos:**
  - la red completa del Metro;
  - las bencinas sin precio (no hay token de la CNE);
  - los avisos solo como enlaces oficiales;
  - cargar estacionamientos de uso público con la regla de la Ley 20.422 (sobre 401 cupos al menos 5 reservados; sobre 500, el 1 %);
  - más lugares de diversión.
- **Calidad:** las evals en CI solo con la etiqueta `evals` (para controlar el costo) y con base local en vez de producción.
- **Identidad:** generé las 3 imágenes con Gemini (prompt y fecha en `docs/identidad.md`).
- **Revisión:** revisé y fusioné cada PR.

En la fase 4, con mi OK por PR, el agente hizo lo siguiente:

- **Producto:** la ubicación en vivo, el aviso de versión nueva y el botón «Usar mi ubicación».
- **Alcance:** la lista única de comunas con límites reales de OpenStreetMap (Nominatim), la migración del tipo `comuna` y la carga en producción de los estacionamientos y lugares de las 24 comunas nuevas, después de mi autorización.
- **Seguridad:** el CAPTCHA invisible con Cloudflare Turnstile. Cargó en Vercel la site key pública que le pasé y verificó en producción que sin token Supabase responde 400.
- **Documentos:** el informe, el documento técnico y este README; corrió las evals en CI (agente 13/15, RAG 10/10) y corrigió la tool de estacionamientos cuando el evaluador marcó una cita sin respaldo.
- **Privacidad (hallazgo H1):** analizó el comentario de quienes probaron la app, revisó el código y detectó que el informe afirmaba que el audio no salía a terceros, aunque el navegador puede enviarlo a su proveedor. Implementó los avisos de ubicación y voz, la línea del chat y la página `/privacidad` con 7 tests nuevos (#64); registró H1 en el informe y en `docs/prueba_usuarios.md` (#65), regeneró los PDF y verificó en producción.

En la fase 4 decidí lo siguiente:

- **Alcance:** ampliar de 4 a las 28 comunas del Gran Santiago con Metro y desplegarlo sin esperar la prueba con 3 personas.
- **Seguridad:** usar Turnstile por accesibilidad (sin puzzles de imágenes). Creé la cuenta de Cloudflare y el widget, y activé el CAPTCHA en Supabase con la clave secreta, que nunca pasó por el agente ni por el repo.
- **Pruebas:** probé el CAPTCHA desde mi navegador (sesión creada con el CAPTCHA exigido).
- **Privacidad:** pedí avisos que no empeoren la experiencia (una sola vez, con alternativa: elegir comuna o escribir) y revisé y aprobé los textos de los avisos y de `/privacidad`.
- **Revisión:** revisé cada PR. Fusioné hasta el #62; desde el #63 los fusionó el agente cuando se lo pedí, con el CI en verde.

| PR                                 | Contenido                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| #1 `f0-monorepo`                   | Workspaces, TypeScript estricto, ESLint, Prettier, Vitest, `.env.example`             |
| #2 `f0-ci`                         | GitHub Actions: lint, tipos, tests y gitleaks                                         |
| #3 `f0-health`                     | API Hono con `/api/health`                                                            |
| #4 `f0-supabase`                   | Migración inicial con PostGIS, pgvector y RLS                                         |
| #5 `f0-pwa`                        | PWA Next.js, manifest, Service Worker y rewrite                                       |
| #6 `f0-prompts`                    | 6 prompts v0.1 y cargador con cabecera validada                                       |
| #7 `f0-brief`                      | `docs/brief.md`                                                                       |
| #8 `f0-vercel-api`                 | Arreglos de despliegue en Vercel y Node 26                                            |
| #9 `f0-deploy`                     | README y cierre de la fase 0                                                          |
| #10 `f1-rpc`                       | RPC `buscar_estacionamientos` y `detalle_estacionamiento` con estado estimado         |
| #11 `f1-seed`                      | Datos sintéticos para Supabase local                                                  |
| #12 `f1-seed-osm`                  | `npm run seed:osm` (Overpass, 4 comunas)                                              |
| #15 `f1-seed-propias-2`            | `npm run seed:propias` desde CSV de plazas verificadas (reemplaza #13)                |
| #16 `f1-api-lectura-2`             | `GET /api/estacionamientos` y `/:id` con rate limit (reemplaza #14)                   |
| #17 `f1-fix-limite`                | Arreglo: el rate limit contaba doble                                                  |
| #18 `f1-api-reportes`              | `POST /api/reportes` con JWT, idempotencia y 10/h por usuario                         |
| #19 `f1-mapa`                      | Pantalla Mapa: MapLibre + OpenFreeMap, filtros, lista accesible, IndexedDB            |
| #21 `f1-detalle-2`                 | Pantalla Detalle: deep links y reporte con confirmación (reemplaza #20)               |
| #22–#25 `f1-cierre`…               | Cierre de la fase 1, vocabulario «estacionamiento» y «cupos», arreglo del diálogo     |
| #26 `f2-llm`                       | Cliente LLM con modelos por variable de entorno y prompts v0.2                        |
| #27 `f2-fichas`                    | 18 fichas del RAG                                                                     |
| #28 `f2-rag-ingesta`               | Ingesta con Voyage y búsqueda híbrida (RRF)                                           |
| #29 `f2-rag-ask`                   | `POST /api/rag/ask` con citas y `eval:rag`                                            |
| #30 `f2-rag-cierre`                | RAG verificado en producción                                                          |
| #31 `f2-tools`                     | 5 tools del agente y lugares de OSM precargados                                       |
| #32 `f2-agente`                    | `/api/chat` (SSE), confirmación de reportes y memoria                                 |
| #33 `f2-evaluador`                 | Evaluador con regeneración única y `eval:agente`                                      |
| #34 `f2-ahorro`                    | Prompt caching y memoria de estacionamientos mostrados                                |
| #35 `f2-asistente`                 | Pantalla Asistente con streaming, confirmación y voz                                  |
| #36 `f2-comparacion`               | Comparación Haiku vs Sonnet (se mantiene Sonnet)                                      |
| #37 `f2-gitignore-agents`          | Ignorar `frontend/AGENTS.md`                                                          |
| #38 `f2-cierre`                    | Evals contra producción y cierre de la fase 2                                         |
| #39 `f2-fix-evaluador`             | Evaluador sin truncarse; turno sin veredicto en memoria                               |
| #40 `f3-dictado-pausas`            | Dictado con más tiempo para hablar (corta tras 4 s de silencio)                       |
| #41 `f3-metro`                     | Red completa del Metro en el mapa, el detalle y el agente                             |
| #42 `f3-claude-meta`               | Meta de `eval:agente` ≥ 10/13                                                         |
| #43 `f3-dockerfile`                | Dockerfile del backend construido en CI y plan B en Cloud Run                         |
| #44 `f3-guia`                      | Pantalla Guía local: lugares, bencinas, tráfico y avisos                              |
| #45 `f3-identidad`                 | Logo, paleta, íconos de la PWA e ilustraciones                                        |
| #46 `f3-prueba-guion`              | Guion de la prueba con 3 personas                                                     |
| #47 `f3-seguridad`                 | Cabeceras de seguridad (CSP, HSTS) y Service Worker completo                          |
| #48 `f3-estacionamientos-publicos` | 603 estacionamientos de uso público con cupos exigidos por la Ley 20.422              |
| #49 `f3-entretencion`              | Entretención (335) y cafés en la guía local                                           |
| #50 `f3-evals-ci`                  | Evals con etiqueta y tests de RLS en CI                                               |
| #51 `f4-checklist`                 | Checklist de producción y falsos positivos de gitleaks                                |
| #52 `f4-readme`                    | README con el estado de la fase 3                                                     |
| #53 `f4-informe`                   | Informe de entrega (`informe.pdf`, 4 páginas)                                         |
| #54 `f3-ubicacion-en-vivo`         | Ubicación en vivo: punto azul, «Seguirme» y distancias exactas en el teléfono         |
| #55 `f4-documento-tecnico`         | Documento técnico (`docs/documento_tecnico.pdf`, 9 páginas)                           |
| #56 `f3-aviso-version`             | Aviso «Hay una versión nueva · Actualizar»                                            |
| #57 `f3-reintentar-ubicacion`      | Botón «Usar mi ubicación» en el Mapa con ayuda según el motivo                        |
| #58 `f3-comunas-config`            | Lista única de comunas con límites reales de OpenStreetMap                            |
| #59 `f3-gran-santiago`             | Alcance ampliado a las 28 comunas del Gran Santiago con Metro                         |
| #60 `f4-docs-alcance`              | Documentación, informe y documento técnico con el nuevo alcance                       |
| #61 `f4-captcha`                   | CAPTCHA invisible (Cloudflare Turnstile) antes de la sesión anónima                   |
| #62 `f4-docs-captcha`              | Informe y documento técnico con el CAPTCHA                                            |
| #63 `f4-readme-final`              | README final: entrega, fase 4 y qué hizo el agente                                    |
| #64 `f4-privacidad`                | Avisos de privacidad (ubicación, voz y chat) y página `/privacidad` (H1)              |
| #65 `f4-informe-hallazgo`          | Hallazgo H1 en el informe, la prueba con usuarios y los PDF                           |
| #66 `f4-readme-privacidad`         | README con el hallazgo H1 y los avisos de privacidad                                  |
| #67 `f4-fix-dictado`               | El dictado lanzaba «Illegal invocation» y nunca empezaba (venía de #40)               |
| #68 `f4-docs-dictado`              | Nota de la prueba de voz y el arreglo del dictado (#67)                               |
| #69 `f4-docs-voz-probada`          | Dictado probado con el micrófono real tras #67                                        |
| #70 `f4-favicon`                   | `favicon.ico` para quitar el 404 y mostrar el ícono en la pestaña                     |
| #71 `f4-informe-estrategia`        | Estrategia de desarrollo en la arquitectura del informe                               |
| #72 `f4-observabilidad`            | Observabilidad con evidencia versionada de producción (`npm run obs:reporte`, ADR-14) |
| #73 `f4-readme-video`              | Video por correo al evaluador y filas #68–#71                                         |
| #74 `f4-checklist-entrega`         | Checklist de producción revisado el 23-dic-2026                                       |
| #75 `f4-checklist-tope`            | Tope de gasto en Anthropic confirmado (US$10 mensual)                                 |
| #76 `f4-iphone-fuera`              | iPhone fuera de alcance en el checklist y el README                                   |
| #77 `f4-autores-documento-tecnico` | Autoría del documento técnico (Grupo 1 e integrantes)                                 |
| #78 `f4-autores-informe`           | Autoría del informe (Grupo 1 e integrantes)                                           |
| #79 `f4-autores-readme`            | Autoría en el README (Grupo 1 e integrantes)                                          |
| #80 `f4-prueba-usuarios-cierre`    | Prueba con 3 personas terminada (único hallazgo H1)                                   |
| #81 `f4-readme-despliegues`        | Por qué hay dos despliegues (web y API)                                               |
| #82 `f4-cierre`                    | Cierre de la fase 4: checklist, video y filas #77–#82                                 |

## Pendientes declarados

- Prueba con 3 personas (guion en `docs/prueba_usuarios.md`): terminada el 23-dic-2026. El único hallazgo fue H1 (faltaba el consentimiento para el GPS y la voz), corregido en producción (#64); no surgieron otros. La meta de 5 hallazgos no se alcanzó y se declara aquí.
- Ordenanzas municipales en la guía solo para Santiago Centro, Providencia, Las Condes y Ñuñoa; en las otras 24 comunas el asistente usa la ley general (Ley 20.422, OGUC, Ley de Tránsito) y lo dice. Avisos enlaza a esas 4 municipalidades y, para el resto, al directorio SINIM.
- App móvil nativa (día 8) y cloud/escalamiento (día 9): fuera de alcance.
- Instalación de la PWA: probada instalada en el teléfono Android de Alex. iPhone (Safari iOS) queda **fuera de alcance** por decisión (23-dic-2026): el HTML trae las etiquetas de Apple, pero la instalación en iOS no se verificó.
- Sin GPS (o fuera de las 28 comunas) se elige una comuna o se reintenta con «Usar mi ubicación»; la búsqueda por dirección necesita un geocodificador (no incluido).
- Tiempos de viaje sin tráfico real: OSRM público (sin garantía de disponibilidad) con estimación local de respaldo; el tráfico real se ve en Waze por deep link. `consultar_trafico` solo acepta coordenadas (sin geocodificador).
- Lugares de la guía local, estacionamientos y Metro: datos de OpenStreetMap cargados a mano (`npm run seed:lugares`, `seed:osm`, `seed:metro`); no hay ingesta programada (Vercel Cron) para OSM, CNE ni CEAD. Las instancias públicas de Overpass fallan a ratos.
- Auth definitiva (Google o enlace mágico): se mantiene la sesión anónima de Supabase del MVP, protegida desde el 21-dic-2026 con CAPTCHA invisible (Cloudflare Turnstile, sin puzzles de imágenes; Supabase valida el token). Los reportes siguen limitados a 10 por hora por usuario y solo se escriben tras la confirmación.
- Observabilidad: logs JSON estructurados del backend en Vercel, con evidencia de producción versionada en [`docs/observabilidad.md`](docs/observabilidad.md) (`npm run obs:reporte`, ADR-14). Langfuse y Sentry quedan fuera de alcance por decisión; no hay alertas automáticas.
- Abrir la app sin red: el Service Worker guarda las páginas visitadas, la portada, la guía y el asistente, y el catálogo guardado (IndexedDB) muestra los últimos estacionamientos; pero el mapa base (teselas de OpenFreeMap) no se guarda, así que sin red solo se ve la lista. El asistente y la guía necesitan red.
- CSP con `'unsafe-inline'` en `script-src`: Next hidrata con scripts en línea y un nonce obligaría a renderizar cada página por petición. El resto de la CSP (orígenes permitidos, sin marcos, sin plugins, sin `eval` en producción) sí aplica.
- Ubicación en vivo (desde el 20-dic-2026): mientras el Mapa, la Guía o el Asistente están visibles, la app sigue la ubicación con `watchPosition` (alta precisión) y se detiene al ocultar la pantalla. La exacta solo se usa en el teléfono (punto azul con círculo de precisión, botón «Seguirme», distancias y orden de la lista); al servidor y al asistente llega redondeada a 3 decimales (~100 m), y solo se vuelve a buscar tras moverse más de 200 m. El consumo de batería depende del teléfono y no se midió.
- Voz del asistente (dictado `SpeechRecognition` y lectura `speechSynthesis`) probada por Alex en su teléfono el 20-dic-2026, antes de #40. Ese PR rompió el dictado en Chrome (`setTimeout` llamado como método lanzaba «Illegal invocation» y la pantalla quedaba en «Escuchando…»); se detectó el 21-dic al verificar los avisos de privacidad y se corrigió en #67, verificado en producción con Chrome headless y probado de nuevo por Alex en su teléfono, con el micrófono real, el 21-dic-2026. No se probó en otros navegadores. Firefox no tiene dictado: el botón se oculta. El dictado escucha en modo continuo y termina tras 4 s de silencio (tope de 30 s); en algunos Android el modo continuo puede repetir palabras. El navegador puede enviar el audio a su proveedor (Google o Apple) para convertirlo en texto: la app lo avisa antes del primer dictado y no fuerza el reconocimiento en el teléfono (`processLocally`), que exige descargar un modelo y no todos los navegadores lo soportan.
- El evaluador corre después de transmitir la respuesta: si reprueba, la UI ya mostró el texto original y lo sustituye con `reemplazo`. Si el evaluador no responde, la respuesta queda (sin `reemplazo`) y entra a la memoria marcada como "no verificada"; un turno reprobado nunca entra.
- Memoria del asistente: guarda el texto de cada turno, los nombres de las tools usadas y los estacionamientos mostrados (id y dirección), no el resto de los resultados.
- El agente no busca lugares por nombre: `buscar_lugares` filtra por tipo y radio (máx. 3 km) desde la ubicación, así que un destino lejano nombrado ("Parque Araucano" desde Providencia) puede no aparecer.
- Estacionamientos: OpenStreetMap solo registra 55 con cupos reservados en las 28 comunas (los que más: San Bernardo 15, Pudahuel 11, Quilicura 9 y Ñuñoa 8). Desde el 20-dic-2026 se cargan además 1.794 **estacionamientos de uso público** (malls, supermercados, clínicas, edificios) que por la Ley 20.422 y la OGUC 2.4.2 deben tener cupos reservados según su tamaño: la app los muestra con una "P" aparte como "por norma debería tener al menos N cupos reservados; no verificado", y los reportes de la gente los confirman o descartan. Casi la mitad no trae dirección ni capacidad total en OSM (se asume el mínimo legal: 1 cupo).
- Metro: solo nombre, líneas y ubicación de las estaciones (OpenStreetMap, carga manual con `npm run seed:metro`). Sin datos de ascensores ni de accesibilidad: la app envía a metro.cl. La Línea 7 (en construcción) no se carga: al abrir, se agrega a `LINEAS_EN_OPERACION` y se vuelve a correr el seed.
- Guía local, Bencinas: sin precios (no hay token de la API de la CNE); la app lista las bencineras de OpenStreetMap por distancia y enlaza a Bencina en Línea. Muchas se llaman solo por su marca ("Copec", "Shell"): se distinguen por la distancia y el enlace al mapa. No se ordena por precio.
- Guía local, Avisos: solo enlaces a fuentes oficiales (Transporte Informa, restricción vehicular del MTT, CEAD, las municipalidades de Santiago, Providencia, Las Condes y Ñuñoa, y el directorio SINIM para las otras 24), verificados el 20-dic-2026. La app no guarda ni resume avisos; sin ingesta CEAD ni Cron.
- Límites comunales simplificados (~50 m) con un margen de 300 m: un punto justo al otro lado de una frontera con una comuna fuera del alcance puede contar como dentro. Se regeneran con `npm run comunas:generar -w backend` (Nominatim).
