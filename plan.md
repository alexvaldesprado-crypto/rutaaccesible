# plan.md — Plan general RutaAccesible

Estrategia: **MVP primero**. Cinco fases verticales; cada una termina desplegada en producción y pasa su puerta de salida antes de empezar la siguiente. El MVP queda listo al cerrar la fase 2. Fecha límite de entrega: viernes 25-dic-2026, 23:59.

Marca cada tarea con `[x]` al terminarla y verificarla en producción. Claude Code debe leer este archivo al inicio de cada sesión para saber qué fase está activa.

**Fase activa:** 3 (fase 2 cerrada el 20-dic-2026: MVP listo, puerta pasada por voz desde un teléfono real; fase 1 cerrada el 19-dic-2026; fase 0 cerrada el 18-dic-2026)

| Fase | Resultado | Puerta de salida | Esfuerzo estimado |
|---|---|---|---|
| 0 Fundaciones | App vacía en producción | URL pública y `/api/health` en verde | 4–6 h |
| 1 Encontrar plaza | Valor central funcionando | Encuentro y reporto una plaza desde el teléfono, en producción | 6–8 h |
| 2 Preguntar al asistente | **MVP completo** | RAG ≥ 8/10 y agente ≥ 9/12 | 10–14 h |
| 3 Completar la rúbrica | UX, identidad, Guía local, CI completo | 5 hallazgos corregidos y CI completo en verde | 8–10 h |
| 4 Cierre | Entrega | Entregado con pendientes declarados | 4–6 h |

Las horas son estimaciones para una persona con Claude Code; se recalibran al cerrar la fase 0.

---

## Antes de empezar (Alex, fuera de Claude Code)

- [ ] Escribir a los profesores (aarmoush@xerax.net): ¿se acepta Vercel en vez de Cloud Run + Secret Manager si se entrega Dockerfile reproducible?
- [ ] Crear cuentas y proyectos: GitHub (repo privado), Vercel, Supabase (región São Paulo), Upstash (vía Marketplace de Vercel), Anthropic (con **tope de gasto**), Voyage AI, Google Cloud (solo Maps: Places API (New) y Routes API, clave restringida).
- [x] Dar acceso de lectura del repo a los profesores (el repo es público desde el 18-dic-2026 para poder proteger `main` en el plan gratuito).
- [x] Copiar `CLAUDE.md`, `spec.md`, `plan.md` y `docs/arquitectura.md` a la raíz del repo.

---

## Fase 0 — Fundaciones

**Objetivo:** la app vacía en producción y los mínimos para que la tarea se corrija cumplidos desde el inicio.

- [x] Monorepo con npm workspaces (`frontend`, `backend`), TypeScript estricto, ESLint, Prettier, Vitest.
- [x] Carpetas obligatorias: `prompts/ rag/ backend/ frontend/ mobile/ docs/ eval/ assets/ supabase/`. `mobile/README.md` declara que la app móvil está fuera de alcance.
- [x] `.gitignore` con `.env*` (salvo `.env.example`); `.env.example` con todos los nombres de `spec.md` §9 y valores vacíos.
- [x] Backend Hono con `GET /api/health` (`{status, version, checks:{db, redis, llm}}`) y test.
- [x] Frontend Next.js con página de inicio, `manifest.webmanifest`, íconos provisorios y Service Worker mínimo (PWA instalable). *Manifest, íconos y `sw.js` verificados en producción; instalación en un teléfono real pendiente de probar.*
- [x] Rewrite `/api/*` del frontend al backend (`BACKEND_URL`).
- [x] Supabase: migración inicial con extensiones (`postgis`, `vector`, `pg_trgm`) y todas las tablas de `spec.md` §5 (las de F3 vacías). RLS activado. *Aplicada en el proyecto `rutaaccesible` (sa-east-1).*
- [x] CI en GitHub Actions: lint, typecheck, tests; gitleaks.
- [x] Protección de `main`: PR obligatorio y CI en verde para hacer merge.
- [x] Dos proyectos en Vercel conectados al repo (`rutaaccesible-web` con raíz `frontend/`, `rutaaccesible-api` con raíz `backend/`, región `gru1`). Variables de entorno cargadas en Vercel. *Cargadas `BACKEND_URL` (web) y `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (api); Upstash y `ANTHROPIC_API_KEY` pendientes (se necesitan en F1 y F2).*
- [x] `docs/brief.md`: problema, usuario, 4 pantallas, elección de modelo (provisoria hasta medir en fase 2).
- [x] `prompts/` con los 6 archivos en versión 0.1 (cabecera y esquema de salida, aunque el contenido sea preliminar).
- [x] README inicial con URLs de producción.

**Puerta de salida:** la URL pública abre la PWA y `/api/health` responde 200 en producción.

**Prompt de arranque para Claude Code:**
> Lee CLAUDE.md, spec.md y plan.md. Estamos en la fase 0. Propón el plan de PRs de esta fase (uno por cambio, ramas `f0-…`) y espera mi OK. No escribas claves en archivos: usa variables de entorno por nombre.

---

## Fase 1 — Encontrar plaza

**Objetivo:** el valor central de la app funciona en producción.

- [x] Script `npm run seed:osm`: descarga por Overpass las plazas `parking_space=disabled` y estacionamientos con `capacity:disabled` de las 4 comunas y hace upsert en `estacionamientos`.
- [x] `supabase/seed.sql` con datos sintéticos (estacionamientos y reportes) para desarrollo local. *(Las plazas propias verificadas en terreno resultaron **no necesarias**: los datos de OSM cubren las 4 comunas. Se mantienen `supabase/datos/plazas_propias.csv` y `npm run seed:propias` por si se agregan después.)*
- [x] RPC `buscar_estacionamientos` con estado estimado (reporte vigente de 45 min; `inexistente` con ≥ 2 reportes).
- [x] Endpoints `GET /api/estacionamientos`, `GET /api/estacionamientos/:id`, `POST /api/reportes` (Zod, idempotencia, rate limit con Upstash).
- [x] Pantalla **Mapa**: MapLibre + OpenFreeMap, ubicación del usuario, marcadores por estado (forma + color), filtros de radio y comuna, lista accesible alternativa.
- [x] Pantalla **Detalle**: datos de la plaza, estado con "último reporte hace N min", deep links a Google Maps y Waze, botones de reporte con diálogo de confirmación.
- [x] Usuario anónimo (`signInAnonymously`) creado al primer reporte.
- [x] Último resultado del mapa guardado en IndexedDB para usarlo sin red.
- [x] Estados vacío, cargando y error en ambas pantallas (versión básica).
- [x] Tests de los endpoints y de la RPC.

**Puerta de salida:** desde un teléfono real, en la URL de producción, encuentro un estacionamiento PcD (datos de OSM) en una de las 4 comunas —por GPS o eligiendo la comuna si estoy fuera de ellas—, abro la navegación y dejo un reporte que aparece en el detalle.

> **✅ Pasada el 19-dic-2026.** Desde un teléfono en Maipú (fuera de alcance → la app pidió comuna): Ñuñoa, radio 500 m → estacionamiento a 395 m → «Ir con Google Maps» → reporte «Libre» confirmado → «Gracias: tu reporte «Libre» quedó registrado»; verificado en la API de producción (estado `libre`). La puerta original exigía una plaza cerca del Costanera Center; se cambió porque las plazas propias no eran necesarias y la prueba fuera de las 4 comunas cubre además el estado sin GPS.

**Prompt de arranque:**
> Lee plan.md: la fase 0 está cerrada y empieza la fase 1. Propón los PRs de la fase 1 en orden y espera mi OK.

---

## Fase 2 — Preguntar al asistente (fin del MVP)

**Objetivo:** asistente con RAG, agente con confirmación, memoria y evaluador; voz incluida.

RAG
- [x] 18 fichas en `rag/documentos/`. *Las redactó el agente con fuentes públicas (alcance académico, PR #27).*
- [x] `rag/ingest.ts`: chunking por encabezados (~500 tokens, 15 % solapamiento), `voyage-4`, upsert idempotente. *PR #28; 87 fragmentos cargados en producción.*
- [x] RPC `buscar_fragmentos` (híbrida con RRF) y `POST /api/rag/ask` con citas. *PR #28 y #29; verificado en producción.*
- [x] `eval/preguntas_rag.csv` (10 preguntas) y `npm run eval:rag` → meta ≥ 8/10. *Local 10/10 (×2); producción 9/10 el 19-dic-2026 (la falla fue del juez, no del RAG).*

Agente
- [x] `llm.ts` con modelos por variable de entorno y log JSON de tokens, latencia y costo estimado por turno.
- [x] Router (Haiku) con salida JSON validada. *PR f2-agente; si falla, el turno sigue con tools.*
- [x] 5 tools con esquemas Zod: `buscar_estacionamientos`, `buscar_lugares` (Places New con field mask; fallback OSM), `consultar_trafico` (Routes), `consultar_guia` (RAG), `reportar_estado`. *PR #31; por decisión del autor, lugares desde OpenStreetMap precargado (sin Google) y tiempos con OSRM + estimación local (ADR-07).*
- [x] Confirmación: token de un solo uso en Redis (TTL 300 s), evento SSE `confirmacion`, `POST /api/agent/confirm`. *PR f2-agente; el modelo nunca ve el token.*
- [x] Memoria de sesión en Upstash Redis (20 turnos, TTL 24 h); solo turnos aprobados. *PR f2-agente: últimos 20 mensajes; el filtro "solo aprobados" se conecta con el evaluador.*
- [x] Evaluador (Haiku) con regeneración única y respuesta segura. *PR f2-evaluador; la memoria guarda solo turnos aprobados. Desde el PR #39 guarda también los turnos sin veredicto, marcados como "no verificados" (decisión de Alex).*
- [x] `POST /api/chat` con SSE (`token`, `tool`, `confirmacion`, `evaluacion`, `reemplazo`, `fin`, `error`). *PR f2-agente; `evaluacion` y `reemplazo` llegan con el evaluador.*
- [x] `eval/casos_agente.json` (12 casos, incluidos 2 de confirmación y 2 de inyección) y `npm run eval:agente` → meta ≥ 9/12. *PR #33; local 11/12 el 20-dic-2026 (A06 falla por falta de búsqueda por nombre en `buscar_lugares`).*
- [x] Comparación Haiku vs Sonnet como modelo de respuesta (casos aprobados, latencia p50, costo por conversación) registrada en `docs/brief.md`. *PR f2-comparacion: Sonnet 11/12, Haiku 8/12; se mantiene Sonnet.*

Pantalla
- [x] Pantalla **Asistente**: streaming, tools usadas visibles, citas enlazadas, tarjeta de confirmación, estado "Revisando…". *PR f2-asistente; `fin` trae las citas.*
- [x] Voz: dictado `SpeechRecognition` (es-CL) con detección de soporte y botón "Escuchar" (`speechSynthesis`). *PR f2-asistente; probada por Alex en su teléfono el 20-dic-2026 (dictado y reporte confirmado), antes de #40. #40 rompió el dictado en Chrome («Illegal invocation»): se detectó el 21-dic al verificar los avisos de privacidad y se corrigió en #67, verificado en producción con Chrome headless y probado de nuevo por Alex en su teléfono el 21-dic-2026.*

**Puerta de salida:** RAG ≥ 8/10 y agente ≥ 9/12 corriendo contra producción, y una conversación completa por voz que termina en un reporte confirmado. **MVP listo.**

> **Evals contra producción (20-dic-2026):**
> - RAG: 10/10.
> - Agente: 10/12 en la corrida completa. A09 y A10 fallaban porque su ubicación solo tenía estacionamientos sintéticos, que existen en local y no en producción. Ahora están junto a estacionamientos reales de OSM y pasan en producción.
> - Conversación por voz: el primer intento falló porque el evaluador se truncaba y el turno no entraba a la memoria (corregido en el PR #39).
>
> **✅ Pasada el 20-dic-2026.** Alex, desde su teléfono y por voz: "¿Hay estacionamientos reservados en Ñuñoa?" → "Reporta el Parking Accesible CEP como libre" → tarjeta → Confirmar. Verificado en producción: `reporte_confirmado_agente` a las 14:31:38 UTC y el estacionamiento con `estado_estimado: libre`. **MVP listo.**

**Prompt de arranque:**
> Lee plan.md: empieza la fase 2. Las fichas del RAG están en rag/documentos/. Propón los PRs en este orden: RAG + eval, tools, agente con confirmación y memoria, evaluador, pantalla Asistente con voz. Espera mi OK.

---

## Fase 3 — Completar la rúbrica

- [x] **Gran Santiago con Metro** (20-dic-2026): de 4 a 28 comunas (con al menos una estación de Metro, más San Joaquín y Vitacura). Migración del tipo `comuna`, seeds por comuna (`--comuna a,b`), listas desplegables, prompts 01 v0.8.0 / 02 v0.5.0 / 06 v0.7.0, evals 15 casos (meta ≥ 12/15). Ordenanzas solo de las 4 originales (pendiente declarado). *PR f3-gran-santiago.*
- [x] **Lista única de comunas** (20-dic-2026): `backend/src/dominio/comunas-fuente.ts` → `npm run comunas:generar` escribe los límites reales de OSM para el backend y el frontend; el alcance deja de ser un rectángulo. *PR f3-comunas-config.*
- [x] **Reintentar ubicación en el Mapa** (20-dic-2026): botón «Usar mi ubicación» en la pantalla sin GPS y junto a «Buscar cerca de», con ayuda según el motivo (permiso, GPS apagado, fuera de las 4 comunas). *PR f3-reintentar-ubicacion.*
- [x] **Aviso de versión nueva** (20-dic-2026, tras la prueba de Alex con una PWA que seguía en la versión anterior): la app compara su commit con `GET /version` al abrir y al volver a primer plano, y ofrece «Actualizar». *PR f3-aviso-version.*
- [x] **Ubicación en vivo** (pedido por Alex el 20-dic-2026): `watchPosition` mientras la pantalla está visible; punto azul con precisión y «Seguirme»; distancias exactas en el teléfono; nueva búsqueda tras 200 m; Guía y Asistente usan la última ubicación. La exacta no sale del teléfono (regla 6). *PR f3-ubicacion-en-vivo.*
- [x] **Entretención en la guía** (pedido por Alex el 20-dic-2026, por la falta de datos): nuevo tipo `entretencion` (bares, pubs, discotecas, cines, teatros, centros culturales) y cafés dentro de Restaurantes; en local: 335 de entretención y 2.109 restaurantes y cafés en las 4 comunas. Pestaña en la Guía y en `buscar_lugares`. *PR f3-entretencion; eval:agente 12/13.*
- [x] **Estacionamientos de uso público** (pedido por Alex el 20-dic-2026, por la falta de datos): ~600 estacionamientos de uso público de OSM como categoría `publico`, con los cupos reservados que exige la Ley 20.422 / OGUC 2.4.2 según su tamaño, siempre "no verificados"; filtro en el mapa, "P" propia, aviso en el detalle y lista aparte en `buscar_estacionamientos`. *PR f3-estacionamientos-publicos; eval:agente 11/13, eval:rag 9/10.*
- [x] **Metro** (pedido por Alex el 20-dic-2026): tabla `estaciones_metro` con la red completa desde OSM (`npm run seed:metro`, 126 estaciones de L1–L6 y L4A), `GET /api/metro`, capa "Mostrar Metro" en el mapa con lista accesible, estación más cercana en el detalle y tool `buscar_metro` del agente (solo 4 comunas). Sin datos de accesibilidad de las estaciones (enlace a metro.cl). *PR f3-metro; eval:agente 13/13 con el caso A13.*
- [x] Pantalla **Guía local**: Lugares, Bencinas (CNE; si no hay acceso a la API, lista sin precio con enlace a Bencina en Línea), Tráfico y Avisos. *PR f3-guia: `/guia` con 4 pestañas; `GET /api/lugares`, `/api/bencineras` (OSM, sin precios) y `/api/trafico`. Avisos = enlaces a fuentes oficiales (decisión de Alex, 20-dic-2026).*
- [ ] ~~`/api/avisos`, ingesta CNE y CEAD; Vercel Cron con `CRON_SECRET`.~~ Pendiente declarado: sin token CNE y avisos solo como enlaces (decisiones del 20-dic-2026). `/api/bencineras` hecho en f3-guia (OSM, sin precios).
- [x] Identidad: `assets/` (logo, paleta, 3 imágenes IA), `docs/identidad.md`; íconos definitivos de la PWA. *PR f3-identidad; imágenes generadas por Alex con Gemini (origen en `docs/identidad.md`).*
- [x] `docs/vibe.md` y design tokens aplicados; estados vacío, cargando y error revisados en las 4 pantallas. *PR f3-identidad.*
- [x] Prueba con 3 personas → `docs/prueba_usuarios.md` con 5 hallazgos y un PR por cada corrección. *Terminada el 23-dic-2026: único hallazgo H1, corregido en #64; sin otros. Meta de 5 no alcanzada, declarada en el informe y el README.*
- [ ] Auth definitiva (Google o enlace mágico) y conversión del usuario anónimo.
- [x] CAPTCHA invisible (Cloudflare Turnstile) antes de la sesión anónima; Supabase valida el token (#61, activo y verificado en producción el 21-dic-2026: sin token → 400).
- [x] Observabilidad con evidencia versionada: `npm run obs:reporte` y `docs/observabilidad.md` con logs reales de producción del 23-dic-2026 (ADR-14). Langfuse y Sentry, fuera de alcance por decisión.
- [x] `backend/Dockerfile` (Node 26 + `@hono/node-server`) construido en CI; README con el plan B en Cloud Run. *PR f3-dockerfile: imagen multi-etapa, usuario `node`, healthcheck; CI la construye y hace prueba de humo. Probada en local contra Supabase; no desplegada en Cloud Run.*
- [x] Evals y tests de RLS en CI, bloqueando el merge. *PR f3-evals-ci: job **Base de datos (RLS y RPC)** en cada PR (Supabase local en el runner, `test:db`); workflow **Evals** solo con la etiqueta `evals` (decisión de Alex del 20-dic-2026, ~US$0,25 por corrida), con Supabase local y la copia de OSM de `eval/datos/`; falla bajo la meta.*
- [x] Headers de seguridad (CSP, HSTS, Permissions-Policy) y Service Worker completo. *PR f3-seguridad: cabeceras en la web (`lib/seguridad.ts`) y en la API (`secureHeaders`); `sw.js` v2 con páginas, estáticos e imágenes. Probado en Chrome: 0 violaciones de CSP con el mapa cargado y páginas sin red. Sin teselas del mapa sin conexión.*

**Puerta de salida:** los 5 hallazgos corregidos y visibles en producción; CI completo en verde.

---

## Fase 4 — Cierre

- [x] Avisos de privacidad (hallazgo de la prueba con usuarios): ubicación antes del permiso, voz antes del primer dictado, línea en el chat y página `/privacidad`. *PR f4-privacidad (21-dic-2026).*
- [ ] Langfuse (trazas del agente) y Sentry (frontend).
- [x] Checklist de producción de `spec.md` §13. *`docs/checklist_produccion.md` (revisado el 23-dic-2026): 8 de 9 puntos ✅ (tope de gasto en Anthropic: US$10 mensual) e iPhone fuera de alcance por decisión. Cerrado, según confirmó Alex el 31-dic-2026.*
- [ ] README: URLs, cómo correr, qué hizo el agente y qué revisó Alex, pendientes (días 8 y 9 del curso), plan B en Cloud Run.
- [ ] Informe PDF ≤ 4 páginas: problema, diagrama de arquitectura, una decisión por sesión, métricas (evals, latencia, costo por conversación) y aprendizajes.
- [x] Video ≤ 3 minutos resolviendo un caso real en la web. *Enviado por correo al evaluador (confirmado por Alex el 31-dic-2026).*
- [ ] Mensaje de entrega con repo, URLs, informe y video.

**Puerta de salida:** entregado antes del 25-dic-2026 23:59.

---

## Trabajo en paralelo de Alex

| Cuándo | Tarea |
|---|---|
| Antes de la fase 0 | Consulta a profesores; cuentas y tope de gasto |
| Durante la fase 1 | Escribir las 18 fichas del RAG; registrar plazas de las zonas de la demo |
| Durante la fase 2 | Logo, paleta y 3 imágenes IA; agendar a las 3 personas de la prueba |
| Durante la fase 3 | Prueba de usuarios y registro de hallazgos |
| Fase 4 | Video e informe |

## Si el tiempo no alcanza

Orden de recorte (de lo primero que se deja fuera a lo último): Avisos → Bencinas → Service Worker completo → auth definitiva → Langfuse. Nunca se recortan: `/api/health`, RAG con citas, agente con confirmación, evaluador, voz, 4 pantallas con estados, CI y README. Todo lo recortado se declara en el informe.
