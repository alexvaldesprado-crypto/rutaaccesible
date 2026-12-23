# Observabilidad

RutaAccesible tiene observabilidad **en producción**. El backend (Hono en Vercel Functions, proyecto `rutaaccesible-api`) escribe un **log JSON estructurado** por cada turno del agente, cada llamada al LLM, cada tool, cada búsqueda y cada error. Los logs quedan en los runtime logs de Vercel.

El plan Hobby de Vercel guarda esos logs solo por un tiempo corto: una consulta de 3 días responde "The hobby plan does not retain runtime logs for the requested time range". Por eso la evidencia se **exporta y versiona en este repo** con `npm run obs:reporte`. La decisión está en el ADR-14 de [`spec.md`](../spec.md).

## Qué se registra (código)

| Evento | Dónde se emite | Campos |
| --- | --- | --- |
| `turno_agente` | `backend/src/agente/turno.ts:259` (tipo en `:82`) | `ok`, `intencion`, `iteraciones`, `tools`, `tokens_entrada`, `tokens_salida`, `tokens_cache_lectura`, `tokens_cache_escritura`, `costo_usd`, `latencia_ms`, `aprobado`, `puntaje`, `resultado` (`original`, `regenerada`, `segura` o `fija`), `fallo` |
| `llm` | `backend/src/llm/llm.ts:85` (tipo en `:41`) | `etiqueta` (router, evaluador, rag…), `modelo`, `ok`, `stop_reason`, tokens, `latencia_ms`, `costo_usd`, `fallo` |
| `tool` | `backend/src/tools/index.ts:52` | `nombre`, `ok`, `codigo` de error, `latencia_ms` |
| `buscar_estacionamientos` | `backend/src/estacionamientos/ruta.ts:33` | `lat` y `lng` **redondeadas a 3 decimales**, `radio_m`, `comuna`, `resultados`, `latencia_ms` |
| `rag_ask` | `backend/src/rag/ruta.ts:43` | resultado y latencia de la guía con citas |
| `reporte_confirmado_agente` | `backend/src/agente/ruta-confirmar.ts:101` | reporte escrito tras la confirmación del usuario |
| `error_*` | `backend/src/crear-app.ts:169` (`error_no_controlado`), `llm.ts` (`error_llm`) y rutas de datos, RAG y reportes | código del error, sin stack ni mensaje del proveedor |
| `health_check_fallo` | `backend/src/health/checks.ts:37` | servicio caído (db, redis o llm) |

- **Costo por llamada:** `costoUsd()` en `backend/src/llm/modelos.ts:36`, con la tabla de precios por modelo, incluida la caché de prompts.
- **Salud:** `GET /api/health` devuelve `{status, version, checks:{db, redis, llm}}`.

**Privacidad (regla 6 de CLAUDE.md):**
- Los logs no traen el texto del usuario, el id de sesión ni el de usuario.
- Las coordenadas se redondean a 3 decimales (~100 m) con `redondear()` de `backend/src/lib/privacidad.ts` antes de llegar al LLM o a un log.
- `revisarPrivacidad()` en `backend/src/observabilidad/reporte.ts` hace fallar el reporte si encuentra una coordenada exacta o un campo personal.

**Tests que lo comprueban:**
- `backend/src/agente/turno.test.ts`: el turno registra `turno_agente` con tokens y costo, y no incluye el texto del usuario.
- `backend/src/llm/llm.test.ts`: cada llamada registra `llm`.
- `backend/src/observabilidad/reporte.test.ts`: agregación, percentiles, privacidad y que la evidencia versionada de producción pase la regla 6.

## Evidencia de producción (23-dic-2026)

**Archivos:**
- [`eval/resultados/observabilidad-eventos-2026-12-23.jsonl`](../eval/resultados/observabilidad-eventos-2026-12-23.jsonl): 74 eventos reales de la API en producción, sin los metadatos de Vercel.
- [`eval/resultados/observabilidad-2026-12-23.json`](../eval/resultados/observabilidad-2026-12-23.json): los agregados.

**Tráfico:** 16 turnos del agente.
- 6 de uso real de la app.
- 10 preguntas sintéticas en 4 conversaciones: estacionamientos, lugares, Metro, tráfico, guía (multas y credencial), bencina y una fuera de alcance (Colina). No crearon reportes.

### Métricas

| Métrica | Valor |
| --- | --- |
| Turnos | 16, todos `ok` (0 errores) |
| Latencia del turno completo | p50 7,9 s · p95 15,0 s |
| Tokens de entrada servidos desde la caché | **84,5 %** (201.438 de 238.259) |
| Tokens de salida | 7.963 |
| Costo LLM | US$0,192 en total · **US$0,012 por turno** |
| Router (Haiku 5.5) | 16 llamadas, p50 898 ms, US$0,007 |
| Evaluador (Haiku 5.5) | 19 llamadas (15 turnos evaluados + 4 regeneraciones), p50 1.433 ms, US$0,010 |
| Intenciones | lugar 4 · guía 4 · estacionamiento 4 · bencina 2 · tráfico 1 · fuera de alcance 1 |
| Evaluador | original 11 · regenerada 2 · segura 2 · fija 1 |
| Tools | `buscar_lugares` 5 · `consultar_guia` 4 · `buscar_estacionamientos` 4 · `buscar_metro` 3 · `consultar_trafico` 1; todas ok (p50 83–679 ms) |

**Hallazgos:**
- El evaluador regeneró 4 respuestas:
  - **2 aprobaron al regenerarse** (tráfico y lugar);
  - **2 terminaron en la respuesta segura**, las dos en turnos de bencina.
  - Es el mecanismo de seguridad funcionando, y queda medido gracias a estos logs. Mejorar las respuestas de bencina queda como hallazgo para después de la entrega.
- La pregunta fuera de alcance terminó en la respuesta fija, sin LLM de respuesta: 0,9 s en el servidor.

### Ejemplos de log (tal como están en producción)

```json
{"evento":"turno_agente","ok":true,"intencion":"lugar","iteraciones":2,"tools":["buscar_metro","buscar_lugares"],"tokens_entrada":8,"tokens_salida":608,"tokens_cache_lectura":11511,"tokens_cache_escritura":6786,"costo_usd":0.024213,"latencia_ms":11204,"aprobado":true,"puntaje":9,"resultado":"original"}
{"evento":"llm","etiqueta":"router","rol":"router","modelo":"claude-haiku-5-5","ok":true,"stop_reason":"end_turn","tokens_entrada":4122,"tokens_salida":22,"tokens_cache_lectura":0,"latencia_ms":1473,"costo_usd":0.000423}
{"evento":"tool","nombre":"buscar_metro","ok":true,"latencia_ms":576}
{"evento":"buscar_estacionamientos","lat":-33.415,"lng":-70.584,"radio_m":500,"comuna":null,"resultados":6,"latencia_ms":1660}
```

## Cómo reproducirlo

```bash
# 1. Exportar los logs de producción de la API (Hobby: solo los recientes)
npx vercel link --yes --project rutaaccesible-api --scope <equipo>
npx vercel logs --environment production --since 55m --limit 10000 --json > logs.jsonl

# 2. Extraer eventos, revisar privacidad y generar los agregados
npm run obs:reporte -w backend -- logs.jsonl 2026-12-23
#    → eval/resultados/observabilidad-eventos-<fecha>.jsonl y observabilidad-<fecha>.json
#    sale con código 1 si algún evento trae coordenadas exactas o datos personales
```

Las evals (`npm run eval:agente`) miden aparte la latencia al primer token (p50 1,15 s en CI) y los casos aprobados.

## Alcance

- **Langfuse** (trazas del agente) y **Sentry** (errores del frontend) quedan **fuera de alcance por decisión** (ADR-14). Los logs JSON ya cubren tokens, costo, latencia, tools, evaluador y errores por turno, sin sumar servicios ni enviar el texto de los usuarios a terceros.
- No hay alertas automáticas ni tablero; la revisión es manual con `obs:reporte`.
- El frontend no envía errores a un servidor; los fallos se muestran al usuario con los estados de error de cada pantalla.
