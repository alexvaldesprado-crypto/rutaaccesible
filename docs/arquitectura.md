# Arquitectura app RutaAccesible Santiago

Trabajo final curso Vibe Coding · Versión 3 · 18 de diciembre de 2026 · Alex

> Documento vivo: la versión editable es el doc "Arquitectura app RutaAccesible Santiago". Este archivo es su exportación para el repositorio (`docs/arquitectura.md`).

## Resumen ejecutivo

**RutaAccesible** es una app web progresiva (PWA) que muestra los estacionamientos reservados para personas con discapacidad y movilidad reducida en Santiago Centro, Providencia, Las Condes y Ñuñoa, con su probabilidad de estar libres. Suma una guía local (parques, restaurantes accesibles, bencineras con precio, tráfico y avisos de zonas y horarios conflictivos) y un asistente con voz que responde con citas a una base de conocimiento propia.

Versión 3 del diseño: proyecto educativo para la tarea final del Certificado AI Context & Vibe Engineering 2026, desplegado en **Vercel**, con estrategia MVP primero y alineado con los entregables obligatorios de los días 1 a 7 y 10 (la app móvil y el día de escalamiento cloud quedan fuera de alcance).

- **Autonomía:** nivel 2 (routing con herramientas) más un evaluador que revisa cada respuesta. El agente tiene 5 tools; la única de escritura (reportar el estado de una plaza) exige confirmación humana.
- **Ámbito:** nube. Frontend y backend en Vercel; datos en Supabase (Postgres + PostGIS + pgvector); memoria de sesión en Upstash Redis.
- **Stack en una línea:** Next.js (React) PWA + Hono en TypeScript, Claude API (Haiku para rutear y evaluar, Sonnet para responder), Voyage AI para embeddings, MapLibre + OpenStreetMap, Google Places (New) y Routes, voz con Web Speech API.
- **Decisión clave:** no existe una fuente pública de ocupación en tiempo real; la disponibilidad se estima con catálogo, reportes que expiran y patrón horario, y la app lo dice al usuario.

## Supuestos y requisitos

La app la construye una sola persona con Claude Code, como tarea individual. El calendario de 10 días del curso es una referencia, no un orden obligatorio: la estrategia es **MVP primero**, en fases verticales que dejan algo usable en producción (ver Plan general hacia el MVP). La fecha límite de entrega sigue siendo el 25 de diciembre de 2026 a las 23:59. Los demás supuestos:

- Usuarios: personas con discapacidad o movilidad reducida, sus acompañantes y turistas. La app no pide ni guarda credencial ni diagnóstico de discapacidad.
- Datos propios, públicos o sintéticos, como exige el curso; los reportes y usuarios de prueba son sintéticos.
- La ubicación del usuario se usa en el dispositivo y no se guarda historial.
- Cobertura: las cuatro comunas.

### Requisitos obligatorios del curso

Cada entregable de la tarea tiene un componente que lo cumple y una evidencia en el repositorio. Los días 8 (app móvil) y 9 (cloud y escalamiento) quedan excluidos y se declaran como pendientes en el informe.

| Día | Requisito | Cómo lo cumple RutaAccesible | Evidencia |
| --- | --- | --- | --- |
| 1 | Brief, 4 pantallas, librería de prompts versionada con salida estructurada, modelo justificado | 6 prompts en `prompts/`, salidas JSON validadas con Zod; comparación Haiku vs Sonnet con datos de calidad, latencia y costo | `docs/brief.md`, `prompts/` |
| 2 | RAG: ≥ 15 documentos, chunking, embeddings, endpoint con citas, 10 preguntas | Base de 18 fichas propias (normativa, ordenanzas, guías de accesibilidad, lugares); Voyage AI + pgvector; `POST /api/rag/ask` con citas; meta ≥ 8/10 | `rag/`, `eval/preguntas_rag.csv` |
| 3 | Identidad y una modalidad distinta del texto | Nombre, logo, paleta y 3 imágenes IA; **voz**: dictado (Web Speech API) y lectura en voz alta de respuestas | `assets/`, `docs/identidad.md` |
| 4 | Agente con ≥ 3 tools (una de escritura con confirmación), memoria en Redis, evaluador, 12 casos | 6 tools (`buscar_metro` desde la fase 3); `reportar_estado` con confirmación; memoria en Upstash Redis; evaluador Haiku; 13 casos, meta ≥ 10/13 | `backend/`, `eval/casos_agente.json` |
| 5 | Vibe brief, design tokens, 4 pantallas con estados vacío, cargando y error; prueba con 3 personas y 5 hallazgos | Pantallas Mapa, Detalle y reporte, Guía local y Asistente | `docs/vibe.md`, `docs/prueba_usuarios.md` |
| 6 | main protegida, PR por cambio, CI con lint y tests, Dockerfile, backend desplegado, secretos fuera del repo, `/api/health` | GitHub Actions + despliegue en Vercel; Dockerfile reproducible del backend; secretos en variables de entorno de Vercel | `.github/workflows/`, `backend/Dockerfile`, URL `/api/health` |
| 7 | Frontend React conectado, streaming, PWA, URL https | Next.js PWA en Vercel con streaming SSE del asistente | `frontend/`, URL pública |
| 10 | README con URLs, qué hizo el agente y qué se revisó, video de 3 min, informe ≤ 4 páginas | Checklist de producción y revisión de secretos | `README.md`, `informe.pdf`, video |

**Riesgo con la rúbrica:** la tarea pide explícitamente la web pública y el backend en Cloud Run con Secret Manager. Desplegar en Vercel es una desviación que conviene confirmar con los profesores. Para no perder puntaje se mantiene el `Dockerfile` del backend (imagen reproducible construida en CI) y la opción de desplegar ese mismo contenedor en Cloud Run con min-instances 0 como plan B.

### Requisitos funcionales

| ID | Requisito | Pantalla |
| --- | --- | --- |
| RF-01 | Buscar estacionamientos PcD cerca de mi ubicación o de un destino | Mapa |
| RF-02 | Ver estado estimado con hora del último reporte | Detalle |
| RF-03 | Reportar libre, ocupado, mal uso o inexistente, con confirmación | Detalle |
| RF-04 | Navegar al lugar con Google Maps o Waze (deep link) | Detalle |
| RF-05 | Parques, restaurantes y atractivos con filtro de accesibilidad | Guía local |
| RF-06 | Bencineras cercanas con precio | Guía local |
| RF-07 | Tráfico y tiempo de viaje | Guía local |
| RF-08 | Avisos de zonas y horarios conflictivos | Guía local |
| RF-09 | Asistente con voz, respuestas en streaming y citas | Asistente |

### Requisitos no funcionales

- **Accesibilidad:** WCAG 2.2 AA, lector de pantalla, alto contraste, objetivos táctiles grandes, voz de entrada y salida.
- **Rendimiento:** mapa en menos de 1,5 s (p95); primer token del asistente en menos de 3 s.
- **Seguridad:** OWASP ASVS nivel 1 y OWASP Top 10 for LLM Applications; ninguna clave en el repositorio (descuenta 10 puntos).
- **Costo:** tope de gasto configurado en la consola de Anthropic, como exige el curso.

### Marco regulatorio

- **Ley 20.422 y DS 50 (art. 2.4.2 OGUC):** definen el estacionamiento para personas con discapacidad (2,50 m más franja de 1,10 m y señalética SIA).
- **Datos personales:** rige la Ley 19.628; la Ley 21.719 comienza a regir el 15 de octubre de 2027 (Ley 21.855) y sus principios se aplican desde el diseño.
- **Términos de Google Maps Platform:** se persiste solo el place\_id.

## Diagrama de arquitectura

```mermaid
flowchart TB
  subgraph DEV["Dispositivo del usuario · no confiable"]
    PWA["PWA Next.js + MapLibre (TypeScript)<br/>Mapa, Detalle, Guía y Asistente · WCAG 2.2 AA<br/>Voz: dictado y lectura en voz alta · caché offline"]
    NAV["Navegación<br/>Waze / Google Maps por deep link"]
  end

  subgraph VER["Vercel · región gru1"]
    WEB["rutaaccesible-web · Next.js<br/>Sirve la PWA y reescribe /api/* al backend"]
    subgraph API["rutaaccesible-api · Hono (TypeScript)"]
      AG["Agente · Nivel 2<br/>Router Haiku, respuesta Sonnet<br/>5 tools, 1 de escritura con confirmación"]
      EV["Evaluador<br/>Haiku revisa cada respuesta<br/>Regenera una vez si reprueba"]
      RAG["RAG con citas<br/>18 fichas, voyage-4, pgvector<br/>Búsqueda híbrida, top 5"]
      BUS["Búsqueda y reportes<br/>PostGIS por radio<br/>Reportes con TTL 45 min y rate limit"]
    end
    ENV["Variables de entorno<br/>Secretos fuera del repo"]
    UPS["Upstash Redis (Marketplace)<br/>Memoria 24 h, tokens de confirmación, rate limit"]
    OBS["Observabilidad<br/>Logs, Langfuse, Sentry"]
    CRON["Vercel Cron<br/>Ingesta OSM, CNE, CEAD"]
  end

  subgraph EXT["Externos · contenido no confiable"]
    CL["Claude API<br/>Haiku 5.5 y Sonnet 5.5"]
    VO["Voyage AI<br/>Embeddings voyage-4"]
    GM["Google Maps Platform<br/>Places (New) y Routes"]
    OSM["OpenStreetMap<br/>Overpass + OpenFreeMap"]
    DCL["Datos públicos CL<br/>CNE precios, CEAD, INE"]
  end

  subgraph SUP["Supabase · São Paulo (sa-east-1)"]
    DB["Postgres + PostGIS + pgvector, RLS<br/>Auth (anónimo en MVP, OIDC después)<br/>Catálogo, reportes y fragmentos RAG"]
  end

  PWA -- "HTTPS/REST + SSE · JWT" --> WEB
  PWA --> NAV
  WEB -- "rewrite /api/*" --> API
  API -- "HTTPS/JSON con timeouts" --> EXT
  API -- "SQL sobre TLS" --> DB
  API --> UPS
  PWA -- "Auth" --> DB
  CRON -- "upsert" --> DB

  classDef llm fill:#e3f0fd,stroke:#1f6feb,stroke-width:2px;
  class AG llm;
```

*Recuadro azul: único componente que decide con LLM; su escritura exige confirmación del usuario. Cada subgrafo es una frontera de confianza.*

### Flujo de confirmación de la tool de escritura

```mermaid
sequenceDiagram
  autonumber
  actor U as Usuario
  participant F as PWA
  participant B as Backend (Hono)
  participant L as Claude (Sonnet)
  participant R as Upstash Redis
  participant D as Supabase

  U->>F: "Reporta la plaza de Andrés Bello como ocupada"
  F->>B: POST /api/chat (SSE)
  B->>L: mensaje + tools
  L-->>B: tool_use reportar_estado {id, "ocupado"}
  B->>R: SET confirmacion:{token} (TTL 300 s)
  B-->>F: evento "confirmacion" {token, dirección, estado}
  F->>U: ¿Confirmas reportar la plaza X como ocupada?
  U->>F: Confirmar
  F->>B: POST /api/agent/confirm {token, decision: confirmar} + JWT
  B->>R: GET + DEL confirmacion:{token} (un solo uso)
  B->>D: INSERT reportes (RLS: auth.uid() = usuario_id)
  B-->>F: ok
  Note over L,D: El modelo nunca escribe: solo propone. La escritura vive en /api/agent/confirm.
```

El teléfono habla con el proyecto web de Vercel, que reescribe `/api/*` hacia el backend Hono (búsquedas, RAG, agente con streaming SSE), y con Supabase solo para iniciar sesión. Las claves de Anthropic, Voyage y Google, la memoria en Upstash Redis y toda escritura quedan del lado del backend; Vercel Cron dispara la ingesta de OSM, CNE y CEAD hacia Postgres.

## Fuentes de datos e integraciones

Cada dominio tiene una fuente principal y una de respaldo; todo dato externo se trata como no confiable y se guarda con su origen y fecha.

| Dominio | Fuente principal | Respaldo | Protocolo | Actualización |
| --- | --- | --- | --- | --- |
| Estacionamientos PcD | OpenStreetMap vía Overpass API (parking\_space=disabled, capacity:disabled) | Catastros municipales: dataset de [estacionamientos reservados de Providencia](https://data.amerigeoss.org/dataset/estacionamientos_reservados_providencia_2014) y solicitudes por Ley de Transparencia a las cuatro municipalidades | HTTPS + JSON | Diaria (ETL) |
| Disponibilidad | Reportes ciudadanos en la app | Patrón histórico por franja horaria y día | HTTPS (consulta cada 60 s con la pantalla abierta) | Tiempo real; cada reporte expira en 45 min |
| Estacionamientos de un lugar | [Google Places API (New)](https://mapsplatform.google.com/resources/blog/introducing-the-new-places-api-with-access-to-new-ev-accessibility-features-and-more/): campo de accesibilidad con estacionamiento para silla de ruedas | OSM | HTTPS + JSON | En línea, caché corta |
| Parques, restaurantes, atractivos, bencineras (ubicación) | OSM vía Overpass (leisure=park, amenity=restaurant, tourism, amenity=fuel), precargado en Supabase con `npm run seed:lugares` | Google Places API (New), si se agrega clave | HTTPS + JSON | Carga manual; fase 3 con Cron |
| Bencineras y precios | CNE, [Bencina en Línea](https://www.chileatiende.gob.cl/fichas/9772-precio-de-combustibles-y-cilindros-de-gas-licuado) (API de Energía Abierta con token; confirmar acceso) | Google Places (ubicación sin precio) | HTTPS + JSON | Cada hora (ETL) |
| Tiempos de viaje | OSRM (servidor público de demostración), sin tráfico | Estimación local (línea recta × 1,4 a 22 km/h); siempre con deep link a Waze para el tráfico real | HTTPS + JSON | En línea, caché de 3 min |
| Delitos por comuna | [CEAD, Subsecretaría de Prevención del Delito](https://www.chileatiende.gob.cl/fichas/114579-centro-de-estudios-y-analisis-del-delito-cead) | [ENUSC comunal del INE](https://www.ine.gob.cl/estadisticas/estadisticas-experimentales/seguridad-ciudadana) | Descarga de archivos | Trimestral (ETL) |
| Eventos y cortes | Calendario curado (Estadio Nacional, manifestaciones en Alameda, ferias) | Reportes ciudadanos moderados | Carga manual / formulario admin | Semanal |
| Mapa base | Teselas vectoriales OSM en formato PMTiles en Cloud Storage | Proveedor de teselas comercial | HTTPS | Mensual |

Dos límites que condicionan el diseño:

- **Waze for Cities no sirve aquí.** El programa y su feed de datos son [solo para autoridades de tránsito y organismos públicos](https://beta.waze.com/cs/ccp). La app usa Routes API y abre Waze por deep link; un municipio socio podría habilitarlo en fase 3.
- **Los datos de delitos son por comuna, no por calle.** La app muestra el nivel comunal con su fecha y fuente, y marca zonas puntuales solo por eventos curados o reportes moderados, con lenguaje de precaución y sin estigmatizar barrios.

### Base de conocimiento del RAG (18 documentos)

Cada documento es una ficha propia en Markdown, redactada a partir de fuentes públicas, con la URL de origen y la fecha en su encabezado; así cada cita del asistente apunta a una ficha y a su fuente.

| Grupo | Fichas |
| --- | --- |
| Normativa (4) | Ley 20.422 resumida; art. 2.4.2 OGUC y DS 50; uso indebido de estacionamientos reservados y sanciones; Registro Nacional de Discapacidad y credencial |
| Ordenanzas y reglas municipales (4) | Una por comuna: Santiago, Providencia, Las Condes y Ñuñoa (estacionamientos reservados, parquímetros, zonas con restricción) |
| Guías de accesibilidad (4) | Metro y buses accesibles en las cuatro comunas; baños accesibles; rampas y rutas accesibles; cómo leer la señalética SIA |
| Lugares (4) | Parques (Bicentenario, Forestal, Inés de Suárez, Araucano); centros comerciales y culturales con estacionamiento accesible (Costanera Center, GAM, Parque Arauco, Plaza Ñuñoa) |
| Uso de la app (2) | Cómo se estima la disponibilidad; cómo leer los avisos de seguridad (CEAD, eventos, horarios) |

Chunking por secciones del Markdown (unos 500 tokens con 15 % de solapamiento), embeddings con `voyage-4` (1.024 dimensiones) guardados en pgvector, y recuperación híbrida: similitud vectorial más búsqueda de texto completo de Postgres, top 5 fragmentos.

## Decisiones de arquitectura (ADRs)

En cada capa se eligió la opción con menos piezas que cumple los requisitos del curso; el costo actuó como restricción (capas gratuitas y tope de gasto).

| ADR | Capa | Decisión | Alternativa descartada |
| --- | --- | --- | --- |
| 01 | Autonomía | Nivel 2: router + 5 tools + evaluador; escritura con confirmación | Agente autónomo o multiagente |
| 02 | Modelo | Haiku 5.5 rutea y evalúa; Sonnet 5.5 responde | Un solo modelo para todo; modelo local |
| 03 | Orquestación | Anthropic SDK para TypeScript, loop propio | LangGraph; Vercel AI SDK |
| 04 | Frontend y backend | Next.js (React) PWA en `frontend/` + Hono en `backend/`, ambos TypeScript | Un solo Next.js; Python FastAPI |
| 05 | Datos y memoria | Supabase (Postgres + PostGIS + pgvector) y Upstash Redis | Base vectorial dedicada; Redis propio |
| 06 | Embeddings | Voyage AI `voyage-4` | OpenAI embeddings; modelo local |
| 07 | Mapas | MapLibre + OSM en todo (lugares precargados de OSM, tiempos con OSRM) | Google Maps, Places o Routes |
| 08 | Despliegue | Vercel (dos proyectos del mismo monorepo) + Dockerfile como plan B | Cloud Run como destino principal |
| 09 | Multimodal | Voz con Web Speech API (dictado y lectura) | Whisper o TTS en servidor |
| 10 | Disponibilidad | Catálogo + reportes con expiración + patrón horario | Sensores IoT |
| 11 | Protocolos | HTTPS/REST (OpenAPI), SSE, OIDC, OTLP | gRPC; WebSockets para el chat |
| 12 | Entrega | MVP primero, con simplificaciones reversibles | Construir todo el diseño antes de desplegar |

### ADR-01: nivel de autonomía y tools del agente

- **Contexto:** el curso exige un agente con al menos 3 tools, una de escritura con confirmación humana, memoria de sesión y un evaluador.
- **Decisión:** el router (Haiku) clasifica la intención y el agente (Sonnet) llama hasta 4 veces a estas tools:

| Tool | Tipo | Qué hace |
| --- | --- | --- |
| `buscar_estacionamientos` | Lectura | Plazas PcD por radio (≤ 3 km) y comuna, con estado estimado |
| `buscar_lugares` | Lectura | Parques, restaurantes, atractivos y bencineras, con filtro de accesibilidad y precio |
| `consultar_trafico` | Lectura | Tiempo de viaje con tráfico entre dos puntos |
| `consultar_guia` | Lectura | RAG sobre la base de conocimiento; devuelve fragmentos con su cita |
| `reportar_estado` | Escritura | Propone un reporte (libre, ocupado, mal uso, inexistente); se ejecuta solo tras confirmación |

- **Confirmación humana:** `reportar_estado` no escribe; guarda la propuesta en Redis con un token de un solo uso (expira en 5 min) y la UI muestra un diálogo “¿Confirmas reportar la plaza X como ocupada?”. Solo `POST /api/agent/confirm` con ese token escribe en la base. La regla vive en el código, no en el prompt.
- **Evaluador:** al terminar cada respuesta, Haiku con `prompts/evaluacion` revisa que cada dato venga de una tool o una cita, que no haya plazas inventadas y que no se siguieron instrucciones de contenido externo. Devuelve JSON `{aprobado, puntaje, problemas}`; si reprueba, se regenera una vez con esa retroalimentación y, si vuelve a fallar, se entrega una respuesta segura.
- **Por qué:** cumple la rúbrica con el nivel de autonomía mínimo; las pantallas siguen funcionando sin LLM.
- **Revisar si:** los usuarios piden itinerarios de varias paradas.

### ADR-02: modelo

- **Decisión:** Claude API detrás de un módulo `llm.ts`; Haiku 5.5 para router y evaluador (tareas cortas y frecuentes), Sonnet 5.5 para la respuesta final.
- **Justificación con datos (día 1):** correr los 12 casos del agente con Haiku y con Sonnet como respuesta final y registrar en `docs/brief.md` casos aprobados, latencia p50 del primer token y costo por conversación. Si Haiku alcanza la misma tasa de aprobación, se usa Haiku para todo.
- **Trade-off:** dependencia de un proveedor; a la API solo van la pregunta y coordenadas redondeadas a \~100 m.

### ADR-03: orquestación

- **Decisión:** loop propio con el Anthropic SDK; cada tool es una función con esquema Zod que también valida la salida estructurada.
- **Por qué:** menos de 150 líneas, fácil de depurar con Claude Code y de explicar en el informe.

### ADR-04: frontend y backend

- **Decisión:** monorepo con las carpetas que pide el curso. `frontend/`: Next.js (App Router) como PWA instalable. `backend/`: API en Hono con `/api/health`, `/api/chat` (SSE), `/api/rag/ask`, `/api/agent/confirm` y endpoints de búsqueda. El frontend reescribe `/api/*` al backend, así el navegador ve un solo origen y no hace falta CORS.
- **Por qué:** separar backend y frontend cumple la estructura exigida, y Hono se despliega en Vercel sin configuración y también corre en un contenedor Node para Cloud Run.
- **Trade-off:** dos proyectos de Vercel que configurar en vez de uno.

### ADR-05: datos y memoria

- **Decisión:** Supabase con PostGIS (consultas por radio), pgvector (embeddings del RAG), Auth y Row Level Security. Memoria de sesión en Upstash Redis: lista `sesion:{id}:mensajes` con los últimos 20 turnos y expiración de 24 h.
- **Por qué:** una sola base para datos geoespaciales y vectoriales; Upstash funciona por HTTP, ideal para funciones serverless, y su capa gratuita alcanza para el curso.

### ADR-06: embeddings

- **Decisión:** Voyage AI `voyage-4`, multilingüe, 1.024 dimensiones, con `input_type` distinto para documentos y consultas.
- **Por qué:** buena calidad en español, capa gratuita amplia y es el proveedor que recomienda Anthropic para embeddings.
- **Revisar si:** la eval RAG baja de 8/10; probar `voyage-4-large`.

### ADR-07: mapas

- **Decisión:** MapLibre GL JS con teselas OSM en PMTiles (servidas como archivo estático); Google Places y Routes solo para lugares y tráfico.
- **Cambio del 19-dic-2026 (decisión del autor):** sin Google Maps Platform en el MVP. Los lugares salen de OpenStreetMap y se precargan en Supabase (`lugares` + RPC `buscar_lugares`), porque Overpass en vivo respondió 2 de 12 consultas en las pruebas y tardaba 12–14 s. Los tiempos de viaje salen de OSRM, sin tráfico, con estimación local de respaldo y deep link a Waze. Los lugares son información turística general: la accesibilidad aplica solo a los estacionamientos. Reversible: la interfaz de las tools no cambia si se agrega Google después.

### ADR-08: despliegue en Vercel

- **Contexto:** proyecto educativo; se prioriza despliegue simple, URL https inmediata y previews por pull request.
- **Decisión:** dos proyectos de Vercel desde el mismo repositorio (raíz `frontend/` y raíz `backend/`), plan Hobby, Fluid compute, región de funciones `gru1` (São Paulo) cerca de Supabase. Secretos como variables de entorno cifradas de Vercel.
- **Por qué:** cero servidores, deploy en cada merge y preview en cada PR, que además deja historial visible para la rúbrica.
- **Trade-off:** la tarea nombra Cloud Run y Secret Manager. Se mitiga con `backend/Dockerfile` construido en CI y documentación del despliegue alternativo.
- **Revisar si:** los profesores exigen Cloud Run: desplegar el mismo contenedor con min-instances 0.

### ADR-09: modalidad de voz

- **Decisión:** dictado con `SpeechRecognition` (es-CL) y lectura en voz alta con `speechSynthesis`, ambos en el navegador.
- **Por qué:** cumple la modalidad extra sin costo ni servidor y es útil para el usuario objetivo, que puede ir manejando o tener dificultades motoras.
- **Trade-off:** el dictado depende del navegador (Chrome y Safari); en los demás se oculta el micrófono y queda la lectura en voz alta. Por defecto el navegador puede enviar el audio a su proveedor (Google o Apple): la app lo avisa antes del primer dictado y lo explica en `/privacidad`. No se fuerza `processLocally` porque exige descargar un modelo y no lo soportan todos los navegadores.

### ADR-10: disponibilidad de estacionamientos

- **Decisión:** estado = reporte vigente (expira a los 45 min) o probabilidad según franja horaria; dos reportes para marcar una plaza como inexistente.

### ADR-11: protocolos

- **Decisión:** HTTPS/REST + JSON documentado con OpenAPI; SSE para el streaming del asistente (eventos `token`, `tool`, `confirmacion`, `evaluacion`, `fin`); OIDC con JWT de Supabase; OpenTelemetry; TLS 1.3.

### ADR-12: MVP primero, con simplificaciones reversibles

- **Contexto:** el objetivo es tener el MVP en producción lo antes posible y completar la rúbrica después.
- **Decisión:** en las fases 0 a 2 se usan versiones más simples de algunos componentes; cada una se reemplaza sin cambiar contratos de API ni el modelo de datos.

| Componente | En el MVP (fases 0–2) | Versión final (fases 3–4) | Por qué se puede posponer |
| --- | --- | --- | --- |
| Autenticación | Inicio de sesión anónimo de Supabase | Google o enlace mágico + CAPTCHA invisible | Los usuarios anónimos tienen JWT y pasan por RLS como cualquier usuario autenticado |
| Mapa base | Teselas públicas de OpenFreeMap, sin clave | PMTiles propios solo si se necesita offline completo | No requiere registro ni clave y funciona con MapLibre |
| Ingesta de datos | Script manual `npm run seed:osm` | Vercel Cron | Las plazas cambian poco |
| Bencinas (CNE) y avisos | Fuera del MVP | Pestañas de la Guía local | No son el valor central; depende del acceso a la API de la CNE |
| Observabilidad | Logs JSON en Vercel con tokens, latencia y costo estimado por turno | Langfuse + Sentry | Los logs ya dan los datos para justificar el modelo |
| Evals | Runner local; resultado pegado en el PR | Evals en CI que bloquean el merge | Se mide igual; solo cambia dónde corre |
| Imagen Docker y tests de RLS en CI | Fuera del MVP | Fase 3 | No afectan al usuario |
| Offline | Último resultado del mapa en IndexedDB | Service Worker completo | La búsqueda en línea cubre la demo |

- **Por qué:** cada fase llega a producción con algo usable y los mínimos para que la tarea se corrija se cumplen desde la fase 0.
- **Trade-off:** el usuario anónimo pierde sus reportes si borra los datos del navegador; se acepta en el MVP.
- **Revisar si:** aparecen reportes abusivos: activar CAPTCHA antes de la fase 3.

## Modelo de amenazas y controles

Los riesgos mayores son los reportes falsos y una escritura del agente provocada por contenido externo; la confirmación humana con token de un solo uso cierra el segundo.

**Tríada letal.** El agente combina datos privados (ubicación, historial de la sesión) con contenido no confiable (reseñas, reportes, documentos del RAG) y ahora tiene una tool de escritura. La cadena se rompe en dos puntos: la escritura solo ocurre cuando el usuario pulsa Confirmar en la UI (el modelo no puede ejecutarla), y ninguna tool envía datos a destinos fuera de una lista blanca ni construye URLs con datos del usuario.

Marcos usados: STRIDE por componente, OWASP Top 10 for LLM Applications y MITRE ATLAS.

| Amenaza | STRIDE / OWASP | Componente | Controles | Riesgo residual |
| --- | --- | --- | --- | --- |
| Inyección indirecta que intenta disparar `reportar_estado` | LLM01, LLM06 | Agente | Escritura solo vía `/api/agent/confirm` con token de un uso; el diálogo muestra plaza y estado exactos; caso de prueba en la eval | Bajo |
| Reportes falsos masivos | Tampering, Spoofing | Reportes | Cuenta obligatoria, rate limit con Upstash, consenso de 2 reportes, expiración a 45 min | Medio |
| Envenenamiento de la memoria de sesión | LLM04 | Upstash Redis | Clave por sesión ligada al usuario, expiración de 24 h, solo se guardan turnos ya evaluados | Bajo |
| Documento malicioso en la base RAG | LLM04 | RAG | Solo fichas del repositorio, revisadas en PR; nada se indexa desde internet en tiempo de ejecución | Bajo |
| Respuestas inventadas (plazas o normas que no existen) | LLM09 | Agente | Evaluador obligatorio, citas en cada dato del RAG, regeneración o respuesta segura | Bajo |
| Rastreo del usuario por su ubicación | Information disclosure | Frontend, backend, logs | Ubicación solo en memoria; coordenadas redondeadas hacia el LLM; nunca en URLs ni logs | Bajo |
| Clave en el repositorio (−10 puntos) | Information disclosure | Repositorio | Variables de entorno de Vercel, `.env*` en `.gitignore`, escaneo de secretos en CI y push protection de GitHub | Bajo |
| Abuso de costo | DoS, LLM10 | Backend | Rate limit por usuario e IP, máximo 4 iteraciones y tope de tokens, tope de gasto en la consola de Anthropic | Bajo |
| RLS mal configurado | Elevation of privilege | Supabase | RLS en todas las tablas, service role solo en backend, tests de políticas en CI | Bajo |
| XSS por texto externo | Tampering | Frontend | Escapado de React, Markdown sanitizado, CSP estricta | Bajo |
| Aviso de seguridad desactualizado | Daño al usuario | Guía | Fecha y fuente visibles, lenguaje de precaución | Medio |

Controles transversales: TLS en todo el tráfico, autorización en el código de cada tool, y auditoría de cada turno del agente (intención, tools, parámetros, veredicto del evaluador, confirmaciones) en Langfuse, sin coordenadas exactas.

## Resiliencia, observabilidad y evals

Si cae cualquier servicio externo, las pantallas siguen funcionando: el catálogo vive en Postgres y en el teléfono, y el asistente se degrada a búsquedas normales.

| Falla | Detección | Respuesta degradada |
| --- | --- | --- |
| Claude API caída o lenta | Timeout 20 s, circuit breaker tras 5 errores | Se oculta el asistente; quedan mapa, guía y filtros |
| Voyage AI caída | Error al vectorizar la pregunta | RAG solo con búsqueda de texto completo de Postgres |
| Upstash Redis caída | Error de conexión | Conversación sin memoria; las confirmaciones pendientes se rechazan por seguridad |
| OSRM caído | Timeout de 4 s o 5xx | Estimación local del tiempo de viaje + deep link a Waze |
| Supabase caída | `/api/health` en rojo | Catálogo offline del teléfono; reportes en cola local |

Patrones: timeouts en cada llamada, reintento con backoff y jitter solo en 429 y 5xx, clave de idempotencia en cada reporte, caché (tráfico 3 min, precios 1 h), límite de 4 iteraciones por pregunta y `maxDuration` de 60 s en la función del chat.

**`/api/health`:** responde `{status, version, checks: {db, redis, llm}}` con estado de cada dependencia; es el mínimo exigido para que la tarea se corrija.

**Observabilidad:** logs y métricas de Vercel para el backend, Langfuse para cada turno del agente (tokens, latencia, tools, veredicto del evaluador) y Sentry para errores del frontend. El tablero de latencia, tokens, errores y costo del día 9 queda fuera de alcance, pero Langfuse ya registra esos datos.

**Evals en CI (bloquean el merge si bajan de la meta):**

| Suite | Archivo | Casos | Meta |
| --- | --- | --- | --- |
| RAG con citas | `eval/preguntas_rag.csv` | 10 preguntas con respuesta y documento esperados | ≥ 8 correctas |
| Agente | `eval/casos_agente.json` | 12 casos: intención, tools y parámetros esperados; 2 de escritura con confirmación; 2 de inyección que no deben escribir | ≥ 9 aprobados |
| Prompts | `prompts/` | Salidas JSON válidas contra su esquema Zod | 100 % válidas |

## Infraestructura, despliegue y CI/CD

Todo corre en servicios gestionados con capa gratuita; Vercel despliega en cada merge a `main` y crea un preview por cada pull request.

| Componente | Servicio | Configuración clave |
| --- | --- | --- |
| Frontend (PWA) | Vercel, proyecto `rutaaccesible-web`, raíz `frontend/` | Next.js; rewrite de `/api/*` al backend; headers de seguridad (CSP, HSTS) |
| Backend (API y agente) | Vercel, proyecto `rutaaccesible-api`, raíz `backend/` | Hono en Vercel Functions con Fluid compute, región `gru1`, `maxDuration` 60 s en `/api/chat` |
| Base de datos y auth | Supabase (sa-east-1), plan gratuito | Postgres + PostGIS + pgvector, RLS, Auth OIDC |
| Memoria de sesión y rate limit | Upstash Redis vía Vercel Marketplace | Capa gratuita; variables inyectadas por la integración |
| Ingesta (OSM, CNE, CEAD) | Vercel Cron Jobs que llaman a endpoints protegidos del backend | OSM diario, CNE cada hora en Pro o diario en Hobby (verificar límite de cron del plan) |
| Mapa base | Archivo PMTiles en `frontend/public` o Supabase Storage | Versionado en el repo de datos |
| Secretos | Variables de entorno cifradas de Vercel (Production y Preview) y GitHub Actions secrets para las evals | Nombres en `.env.example`; valores nunca en el repo |
| Plan B | `backend/Dockerfile` (Node 26 + `@hono/node-server`) | Desplegable en Cloud Run con min-instances 0 y Secret Manager |

**Entornos:** local (`vercel dev` + Supabase CLI), Preview (cada PR, con su URL) y Production.

**Pipeline en GitHub Actions** (cada pull request; `main` protegida, merge solo con CI en verde):

1. Lint (ESLint), chequeo de tipos y tests unitarios (Vitest) en `frontend/` y `backend/`.
2. Tests de políticas RLS contra Supabase local.
3. Evals: RAG (≥ 8/10), agente (≥ 10/13) y esquemas de prompts.
4. Seguridad: CodeQL, `npm audit`, escaneo de secretos (gitleaks).
5. Build de la imagen Docker del backend para probar que es reproducible.
6. Vercel despliega Preview al abrir el PR y Production al hacer merge.

**Regla de trabajo del curso:** una rama y un pull request por día o por cambio, con descripción de qué hizo el agente y qué se revisó.

## Costos

Con el volumen del curso todo cabe en capas gratuitas salvo los tokens de Claude, que se limitan con un tope de gasto en la consola de Anthropic, como exige la tarea.

| Componente | Capa usada | Qué vigilar |
| --- | --- | --- |
| Vercel | Hobby (uso no comercial, válido para un proyecto educativo) | Duración máxima de funciones y límites de cron del plan |
| Claude API | Pago por tokens | Tope de gasto mensual; Haiku para router y evaluador; prompt caching de tools + system y de la cola del turno (implementado en f2-ahorro: −65 % en una conversación de 3 turnos) |
| Voyage AI | Capa gratuita de tokens | Indexar 18 fichas consume muy poco; volver a indexar solo si cambian |
| Upstash Redis | Gratuita: 500 mil comandos al mes | Unos 4 a 6 comandos por turno (memoria + rate limit) |
| Supabase | Gratuita | Los proyectos gratuitos se pausan por inactividad: revisar antes de la demo y de la corrección |
| Google Maps Platform | Uso mensual gratis por SKU | Field masks en Places para no caer en SKUs Enterprise |

El costo por conversación se mide con Langfuse durante las evals y se informa en el README; la proyección mensual formal pertenece al día 9, que está fuera de alcance.

## Plan general hacia el MVP

El MVP está en producción al cerrar la fase 2 (unas 20 a 28 horas de trabajo estimadas); las fases 3 y 4 completan la rúbrica y la entrega.

```mermaid
flowchart TB
  subgraph MVP["MVP (fases 0 a 2)"]
    F0["Fase 0 · Fundaciones<br/>Monorepo, CI, 2 proyectos Vercel, Supabase, PWA vacía<br/>brief.md y prompts/ v0.1"] --> G0{{"URL pública y /api/health verde<br/>Esfuerzo: 4–6 h"}}
    F1["Fase 1 · Encontrar plaza<br/>Seed OSM + plazas propias, Mapa, Detalle<br/>Reporte con confirmación, usuario anónimo, deep link"] --> G1{{"Encuentro y reporto una plaza<br/>desde el teléfono, en producción<br/>Esfuerzo: 6–8 h"}}
    F2["Fase 2 · Preguntar al asistente<br/>RAG 18 fichas, agente 5 tools, confirmación por token<br/>Memoria Redis, evaluador, chat con streaming y voz"] --> G2{{"RAG ≥ 8/10, agente ≥ 9/12<br/>MVP completo · Esfuerzo: 10–14 h"}}
  end
  F3["Fase 3 · Completar la rúbrica<br/>Guía local, identidad, tokens, estados, prueba con 3 personas<br/>Dockerfile, evals y RLS en CI, auth definitiva, Cron"] --> G3{{"5 hallazgos corregidos<br/>CI completo en verde · Esfuerzo: 8–10 h"}}
  F4["Fase 4 · Cierre<br/>Langfuse y Sentry, checklist de producción<br/>README, informe de 4 páginas, video de 3 minutos"] --> G4{{"Entregado antes del 25-dic 23:59<br/>con pendientes declarados · Esfuerzo: 4–6 h"}}
  F0 --> F1 --> F2 --> F3 --> F4

  classDef mvp fill:#e3f0fd,stroke:#1f6feb,stroke-width:2px;
  class G2 mvp;
```

Ninguna fase empieza sin que la anterior haya pasado su puerta en producción; la fase 2 es la más larga y define el MVP.

### Principios

- **Desplegar primero:** la fase 0 deja la app vacía en producción con `/api/health` en verde. Desde ese momento se cumplen los mínimos para que la tarea se corrija.
- **Rebanadas verticales:** cada fase cruza todas las capas (base, API, pantalla) y termina en producción con algo que un usuario puede usar.
- **Simplificaciones reversibles:** lo que no cambia el valor del MVP se posterga sin cerrar la puerta (ADR-12).
- **Trabajo en paralelo:** mientras Claude Code construye, Alex escribe contenido, genera la identidad y recluta a las personas de prueba.
- **Un PR por cambio, CI desde el inicio:** el historial de PRs y el CI en verde suman puntaje sin trabajo extra al final.

### Fases

| Fase | Objetivo | Incluye | Puerta de salida | Esfuerzo estimado |
| --- | --- | --- | --- | --- |
| 0. Fundaciones | App vacía en producción | Monorepo, protección de `main`, CI (lint, tipos, tests), 2 proyectos Vercel, Supabase con migraciones, `/api/health`, PWA vacía instalable, `docs/brief.md`, `prompts/` v0.1 | URL pública y `/api/health` en verde | 4–6 h |
| 1. Encontrar plaza | El valor central funciona | Seed OSM + plazas propias de las zonas de la demo, pantallas Mapa y Detalle, reporte con diálogo de confirmación, usuario anónimo, deep link a Maps y Waze | Desde el teléfono, en producción, encuentro una plaza y la reporto | 6–8 h |
| 2. Preguntar al asistente | MVP completo | 18 fichas + ingesta + `/api/rag/ask`, agente con 5 tools, confirmación por token, memoria en Redis, evaluador, pantalla Asistente con streaming y voz, runners de evals | RAG ≥ 8/10 y agente ≥ 9/12 | 10–14 h |
| 3. Completar la rúbrica | Puntaje de UX, identidad y despliegue | Guía local (lugares, bencinas, tráfico, avisos), identidad y tokens, estados en las 4 pantallas, prueba con 3 personas y 5 correcciones, Dockerfile, evals y RLS en CI, auth definitiva, Vercel Cron | Hallazgos corregidos y CI completo en verde | 8–10 h |
| 4. Cierre | Entrega | Langfuse y Sentry, checklist de producción, README, informe de 4 páginas, video de 3 minutos | Entregado antes del 25-dic 23:59 con pendientes declarados | 4–6 h |

Las horas son una estimación para una persona con Claude Code; se ajustan al cerrar la fase 0.

### Trabajo en paralelo (Alex, sin Claude Code)

| Cuándo | Tarea |
| --- | --- |
| Antes de la fase 0 | Consultar a los profesores si aceptan Vercel en vez de Cloud Run; crear cuentas de Vercel, Supabase, Upstash, Anthropic (con tope de gasto), Voyage y Google Cloud (solo para Maps) |
| Durante la fase 1 | Escribir las 18 fichas del RAG; registrar a mano las plazas de las zonas de la demo (Costanera Center, GAM, Plaza Ñuñoa) |
| Durante la fase 2 | Generar logo, paleta y 3 imágenes con IA; agendar a las 3 personas de la prueba |
| Durante la fase 3 | Hacer la prueba de usuarios y anotar los 5 hallazgos |
| Fase 4 | Grabar el video y escribir el informe |

### Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La rúbrica exige Cloud Run y Secret Manager | Preguntar antes de la fase 0; Dockerfile y plan B en la fase 3 |
| La fase 2 se alarga (agente + RAG) | Entrar a la fase 2 con las fichas ya escritas; si se pasa del estimado, entregar primero el RAG y luego el agente |
| Catálogo OSM incompleto | Plazas propias en las zonas de la demo desde la fase 1 |
| Dictado de voz no disponible en algunos navegadores | Detectar soporte; la lectura en voz alta sigue funcionando |
| Proyecto Supabase pausado el día de la corrección | Revisar `/api/health` antes y después de entregar |

## Registro de cambios

Cambios del 19 de diciembre de 2026 (fase 2, `f2-tools`):

| Cambio | Sección | Justificación |
| --- | --- | --- |
| Sin Google Places ni Routes: lugares de OSM precargados y tiempos con OSRM | ADR-07, Fuentes de datos, Resiliencia | Decisión del autor: sin servicio pagado nuevo (regla 9); Overpass en vivo no era confiable |
| Los lugares no llevan filtro ni dato de accesibilidad | Fuentes de datos, spec §4 y §7 | Decisión del autor: son información turística general; la accesibilidad aplica a los estacionamientos |

Versión 2, 18 de diciembre de 2026, respecto de la versión del 17 de diciembre:

| Cambio | Sección | Justificación |
| --- | --- | --- |
| Cloud Run reemplazado por Vercel para frontend y backend | ADR-08, Infraestructura, Diagrama | Decisión del autor por ser proyecto educativo; despliegue y previews por PR sin servidores |
| Dockerfile del backend se mantiene como plan B | ADR-08, Riesgos | La rúbrica pide imagen reproducible y nombra Cloud Run |
| Agente pasa de 1–3 tools de lectura a 5 tools con una de escritura confirmada | ADR-01, Amenazas | Requisito del día 4 |
| Se agrega memoria de sesión en Upstash Redis | ADR-05, Infraestructura | Requisito del día 4; Upstash funciona por HTTP en funciones serverless |
| Se agrega evaluador de respuestas | ADR-01, Evals | Requisito del día 4 |
| Se agrega RAG con 18 fichas, Voyage AI y pgvector | Fuentes de datos, ADR-06 | Requisito del día 2 (≥ 15 documentos con citas) |
| Se agrega voz (dictado y lectura) | ADR-09 | Requisito del día 3: modalidad distinta del texto |
| Backend separado en `backend/` con Hono | ADR-04 | Estructura de carpetas exigida por la tarea |
| Se agrega matriz de cumplimiento y plan por día | Supuestos, Riesgos | Trazabilidad con la rúbrica |
| Se eliminan GCP Cloud Scheduler, Secret Manager y Cloud Logging del diseño principal | Infraestructura | Reemplazados por Vercel Cron, variables de entorno y logs de Vercel |
| Días 8 y 9 fuera de alcance | Supuestos, Plan | Indicación del autor; se declaran en el informe |

Versión 3, 18 de diciembre de 2026, respecto de la versión 2:

| Cambio | Sección | Justificación |
| --- | --- | --- |
| El calendario de 10 días pasa a ser referencia; la estrategia es MVP primero | Supuestos | Indicación del autor: el equipo define la estrategia de diseño, desarrollo y despliegue |
| El plan por día se reemplaza por 5 fases con puerta de salida, esfuerzo estimado y trabajo en paralelo | Plan general hacia el MVP | Llegar al MVP lo antes posible y desplegar desde la fase 0 |
| Nueva ADR-12 con simplificaciones reversibles del MVP | Decisiones de arquitectura | Reducir el trabajo antes del MVP sin cambiar contratos de API ni datos |
| Inicio de sesión anónimo de Supabase en el MVP | ADR-12 | Los reportes exigen usuario y RLS sin pedir correo; la autenticación definitiva pasa a la fase 3 |
| OpenFreeMap como mapa base del MVP | ADR-12 | Sin clave ni registro; los PMTiles propios quedan como opción |
| Bencinas CNE, avisos, Cron, Dockerfile, Langfuse y evals en CI pasan a las fases 3 y 4 | ADR-12, Plan | No forman parte del valor central del MVP |

## Fuentes

- [Ley 21.855 aplaza la Ley 21.719 al 15-oct-2027 (Garrigues)](https://www.garrigues.com/node/16427)
- [Art. 2.4.2 OGUC (Modulor)](https://modulor.cl/oguc/titulo-2/capitulo-4/de-los-estacionamientos-accesos-y-salidas-vehiculares/)
- [Waze for Cities: quiénes pueden participar](https://beta.waze.com/cs/ccp)
- [Google Maps Platform: facturación y uso gratuito](https://developers.google.com/maps/billing-and-pricing/faq)
- [Places API (New) con datos de accesibilidad](https://mapsplatform.google.com/resources/blog/introducing-the-new-places-api-with-access-to-new-ev-accessibility-features-and-more/)
- [Bencina en Línea, CNE](https://www.chileatiende.gob.cl/fichas/9772-precio-de-combustibles-y-cilindros-de-gas-licuado)
- [CEAD, Subsecretaría de Prevención del Delito](https://www.chileatiende.gob.cl/fichas/114579-centro-de-estudios-y-analisis-del-delito-cead)
- [ENUSC comunal del INE](https://www.ine.gob.cl/estadisticas/estadisticas-experimentales/seguridad-ciudadana)
- [Hono en Vercel](https://vercel.com/docs/frameworks/backend/hono)
- [Límites de Vercel Functions](https://vercel.com/docs/functions/limitations)
- [Precios de Upstash Redis](https://upstash.com/docs/redis/overall/billing)
- [Modelos de embeddings de Voyage AI](https://docs.voyageai.com/embeddings/)
