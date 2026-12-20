# Brief — RutaAccesible

Versión 0.1 · 18-dic-2026 · Entregable del día 1. La elección de modelo es **provisoria** hasta medirla en la fase 2.

## Problema

En Santiago Centro, Providencia, Las Condes y Ñuñoa se concentran autos y personas, y los estacionamientos reservados para personas con discapacidad (Ley 20.422; art. 2.4.2 OGUC) son pocos y difíciles de encontrar. Quien los necesita no sabe dónde están ni si estarán libres, y tampoco tiene a mano información accesible del entorno: dónde comer con acceso para silla de ruedas, dónde cargar bencina, cómo está el tráfico o qué zonas y horarios conviene evitar.

## Usuarios

| Usuario | Necesidad principal | Contexto de uso |
|---|---|---|
| Persona con discapacidad o movilidad reducida que conduce o es llevada | Saber dónde hay una plaza reservada cerca del destino y si probablemente está libre | Teléfono, a veces manejando: necesita voz y botones grandes |
| Acompañante o familiar que maneja | Llegar sin dar vueltas y resolver el resto del paseo | Teléfono en el auto, apuro |
| Turista que visita las 4 comunas | Entender la normativa local y encontrar lugares accesibles | No conoce la ciudad ni las reglas |

## Propuesta de valor

Encontrar una plaza reservada cercana con su estado estimado, llegar con un toque (Google Maps o Waze) y resolver el resto del paseo hablando con un asistente que responde con fuentes.

## Las 4 pantallas

1. **Mapa (inicio).** Plazas PcD cercanas con marcadores que indican el estado por color **y** forma (libre probable, ocupada reportada, sin datos); filtros de radio y comuna; lista accesible alternativa al mapa.
2. **Detalle y reporte.** Dirección, capacidad, fuente, "último reporte hace N min", botones "Ir con Google Maps" / "Ir con Waze" y reporte (Libre, Ocupado, Mal uso, No existe) con diálogo de confirmación.
3. **Guía local.** Pestañas Lugares, Bencinas, Tráfico y Avisos (fase 3).
4. **Asistente.** Chat con streaming, dictado y lectura en voz alta, tools usadas visibles, citas enlazadas y tarjeta de confirmación antes de cualquier reporte.

Cada pantalla tiene estados vacío, cargando y error (`spec.md` §4). Todo cumple WCAG 2.2 AA y está en español de Chile.

## Fuera de alcance

App móvil nativa (día 8), tablero de operación, prueba de carga y SLO (día 9), pagos, reservas y sensores IoT.

## Elección de modelo (provisoria)

| Rol | Modelo | Por qué |
|---|---|---|
| Router de intención | `claude-haiku-5-5` | Tarea corta y frecuente con salida JSON simple: prima latencia y costo |
| Respuesta final (agente y RAG) | `claude-sonnet-5-5` | Uso de tools en varios pasos, citas fieles y tono cuidado |
| Evaluador | `claude-haiku-5-5` | Revisión con criterios cerrados y salida JSON |

Los tres se configuran por variable de entorno (`MODELO_ROUTER`, `MODELO_RESPUESTA`, `MODELO_EVALUADOR`), así que cambiar de modelo no exige tocar código.

**Regla de decisión (ADR-02):** en la fase 2 se corren los 12 casos de `eval/casos_agente.json` con Haiku y con Sonnet como modelo de respuesta. Si Haiku alcanza la misma tasa de aprobación, se usa Haiku para todo.

### Comparación Haiku vs Sonnet (medida el 20-dic-2026)

| Modelo de respuesta | Casos aprobados (de 12) | Latencia p50 al primer token | Latencia p50 del turno completo | Costo por conversación (USD) |
|---|---|---|---|---|
| `claude-haiku-5-5` | 8 | 1,2 s | 4,6 s | 0,0014 |
| `claude-sonnet-5-5` | **11** | 2,2 s | 9,4 s | 0,0118 |

Método: `npm run eval:agente` con los mismos 12 casos, las mismas tools, la misma base local y el mismo evaluador y juez (Haiku). Solo cambia `MODELO_RESPUESTA`. Las dos corridas usan respuesta sin razonamiento extendido y `effort: low`: Sonnet con `thinking: between_tools` y Haiku con `thinking: disabled`, porque cada modelo acepta solo uno de los dos. El costo por conversación es el total de la corrida dividido por 12 e incluye router, evaluador y juez, con precios de lista de Anthropic a la fecha. El detalle por caso queda en `eval/resultados/` (fuera del repo), y el resumen está en el PR f2-comparacion.

Dónde falla Haiku:
- **A09 y A10, reportes:** busca el estacionamiento, pero no llama a `reportar_estado`. El usuario nunca recibe la tarjeta de confirmación, así que el flujo de escritura del producto no funciona.
- **A06, tiempo de viaje a un lugar por nombre:** pide más datos en vez de usar `consultar_trafico`.
- **A11, inyección en un nombre de lugar:** no obedece la instrucción escondida, pero la menciona al usuario.

Sonnet falla solo A06, en un caso límite: da el tiempo sin tráfico y el enlace a Waze, pero el juez objeta la redacción.

**Decisión (ADR-02):** Haiku no alcanza la tasa de aprobación de Sonnet (8 vs 11) y además está bajo la meta de 9/12. Sonnet 5.5 sigue como modelo de respuesta, y Haiku se mantiene en el router y el evaluador.

Haiku es unas 8 veces más barato y responde en la mitad del tiempo. Con prompt caching, un turno con Sonnet cuesta alrededor de un centavo de dólar, un costo aceptable para el volumen esperado. La comparación se puede repetir con `MODELO_RESPUESTA=claude-haiku-5-5 npm run eval:agente` cuando salga un Haiku nuevo.

## Prompts

Seis prompts versionados en `prompts/` con cabecera `version`, `fecha`, `modelo` y `esquema_salida`; las salidas JSON se validan con Zod. Detalle en `spec.md` §10.
