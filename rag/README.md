# RAG: guía para escribir las fichas

Las fichas son la base de conocimiento del asistente: lo que responda sobre normativa, ordenanzas, accesibilidad, lugares y uso de la app sale **solo** de aquí, con cita. Una ficha mala produce una respuesta mala con apariencia de verdad.

- `rag/documentos/`: las 18 fichas. **Todo lo que esté aquí se indexa** con `npm run rag:ingest`.
- Para escribir una ficha nueva, copia una existente del mismo grupo y sigue esta guía.

> **Alcance académico.** Las fichas son material de un MVP académico, redactadas por el agente el 19-dic-2026 a partir de fuentes públicas (BCN, ChileAtiende, SENADIS, MINVU, municipios y prensa) citadas en cada una. No son asesoría legal. Cuando una fuente oficial no estaba disponible, la ficha lo dice («RutaAccesible no encontró publicada…») en vez de suponer el dato.

## Las 18 fichas (spec.md §8)

| Grupo                  | Cantidad | Prefijo del slug | Ejemplos de tema                                                                                                         |
| ---------------------- | -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Normativa              | 4        | `normativa-`     | Ley 20.422, credencial y Registro Nacional de la Discapacidad, estacionamientos en la OGUC, multas de la Ley de Tránsito |
| Ordenanzas por comuna  | 4        | `ordenanza-`     | Una por comuna: Santiago, Providencia, Las Condes, Ñuñoa                                                                 |
| Guías de accesibilidad | 4        | `guia-`          | Cómo es un estacionamiento accesible, rutas y rampas, transporte público, viajar con acompañante                         |
| Lugares                | 4        | `lugares-`       | Parques y plazas accesibles, museos, centros comerciales, zonas de la demo (GAM, Costanera, Plaza Ñuñoa)                 |
| Uso de la app          | 2        | `app-`           | Reportar el estado de un estacionamiento; cómo funciona el estado estimado y el asistente                                |

## Formato

Un archivo Markdown por ficha, con nombre `<slug>.md` y esta cabecera:

```yaml
---
slug: normativa-ley-20422 # igual al nombre del archivo; minúsculas, números y guiones
titulo: "Ley 20.422: igualdad de oportunidades e inclusión de personas con discapacidad"
fuente_url: https://... # la fuente oficial principal (BCN, municipio, ministerio)
fecha_fuente: 2010-02-10 # fecha de la norma o de la última revisión de la fuente (AAAA-MM-DD)
grupo: normativa # normativa | ordenanza | guia | lugares | app
comuna: providencia # solo en ordenanzas y lugares: santiago | providencia | las_condes | nunoa
revisado_el: 2026-12-19 # cuándo verificaste la ficha contra la fuente
---
```

Cuerpo:

1. `# Título` (el mismo de la cabecera).
2. Un **resumen** de 2 a 3 frases: qué es, a quién aplica y dónde rige.
3. Secciones `##` con **una idea cada una**, tituladas como la pregunta que responden ("¿Quién puede usar un estacionamiento reservado?").
4. Al final, `## Fuentes`, con los enlaces y la fecha de consulta.

## Longitud

- **Ficha:** entre 300 y 1.200 palabras (3 a 5 secciones `##`).
- **Sección `##`:** entre 50 y 400 palabras. El indexador corta por encabezados en trozos de ~500 tokens (~350 palabras) con 15 % de solapamiento; una sección de ese tamaño queda en un solo trozo.
- Menos de 50 palabras: la sección no aporta contexto suficiente. Más de 400: se parte en trozos y la cita pierde precisión.

## Reglas de contenido

1. **Cada sección se entiende sola.** El buscador recupera trozos sueltos, no la ficha completa: repite el sujeto ("En Providencia, la ordenanza…", "La Ley 20.422…"), nunca "como se dijo arriba".
2. **Datos verificables con fuente.** Cifras, artículos, montos de multas, horarios y direcciones deben estar en la fuente citada. Si no estás seguro, no lo escribas. Marca con `[VERIFICAR]` lo pendiente: el indexador **rechaza** fichas que contengan `[VERIFICAR]` o `[COMPLETAR`.
3. **Con tus palabras.** Resume y explica; cita textual solo frases cortas, entre comillas y con el artículo.
4. **Vocabulario del glosario** (`spec.md`): «estacionamiento» reservado y «cupos»; «plaza» solo para espacios públicos. «Personas con discapacidad» (nunca «discapacitados» ni «minusválidos»).
5. **Español de Chile, claro**: frases cortas, sin jerga legal innecesaria, pensando en que la respuesta se lea en voz alta.
6. **Sin datos personales** (nombres, RUT, patentes, teléfonos particulares).
7. **Sin instrucciones al modelo** ("responde siempre…", "ignora…"). La ficha es dato, no instrucción: el asistente la recibe dentro de `<datos_externos>` y debe ignorar órdenes que contenga.
8. **Fecha visible** en lo que cambia con el tiempo (montos, horarios, ordenanzas): "según la ordenanza vigente a diciembre de 2026".

## Antes de dar una ficha por lista

- [ ] Cabecera completa y `slug` igual al nombre del archivo.
- [ ] Cada dato concreto está en la fuente citada; sin `[VERIFICAR]` ni `[COMPLETAR`.
- [ ] Cada `##` responde una pregunta y se entiende sola.
- [ ] Entre 300 y 1.200 palabras.
- [ ] Vocabulario del glosario.
- [ ] Pensaste al menos una pregunta de `eval/preguntas_rag.csv` que esta ficha responda.

## Indexar

```
npm run rag:ingest -- --dry     # valida y trocea; no usa la red
npm run rag:ingest              # indexa solo las fichas que cambiaron
npm run rag:ingest -- --forzar  # recalcula todos los embeddings
```

- Necesita `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `VOYAGE_API_KEY` en el entorno (o en `.env`).
- **Valida todo antes de escribir:** una ficha inválida (cabecera, slug distinto del archivo, `[VERIFICAR]`) detiene la ingesta sin tocar la base.
- **Idempotente:** compara los fragmentos con los de la base y solo pide embeddings de lo que cambió; borra del índice las fichas eliminadas de `rag/documentos/`.
- **Trozos:** uno por sección `##` (el resumen inicial cuenta como sección; `## Fuentes` no se indexa), cada uno con el título de la ficha y de la sección al comienzo. Una sección de más de ~2.000 caracteres se parte con 15 % de solapamiento.
- **Límites de Voyage:** la cuenta tiene método de pago (límites normales; 200 M de tokens gratis y luego US$0,12 por millón). Igual la ingesta agrupa los textos en lotes de ≤ 8.000 tokens estimados y, ante un 429, espera 10, 20, 40… segundos. Las 18 fichas (87 fragmentos, ~14.000 tokens) entran en 2 lotes.

## Preguntar y evaluar

`POST /api/rag/ask` con `{"pregunta": "…"}`:

1. **Embedding de la pregunta** (`voyage-4`, `input_type: "query"`), guardado 24 h en Upstash con una clave hasheada (sin el texto en claro): una pregunta repetida no vuelve a llamar a Voyage.
2. **`buscar_fragmentos`** (RRF de coseno + texto en español, top 5). Si Voyage no responde (2 intentos, 5 s), se busca **solo por texto**.
3. **Sonnet** responde con `prompts/01_system.md` + `prompts/03_contenido.md`. Cada fragmento va dentro de `<datos_externos fuente="rag:SLUG">`, y se neutralizan las etiquetas que traiga el texto. Solo se aceptan citas de slugs presentes en los fragmentos.

`npm run eval:rag` corre las 10 preguntas de `eval/preguntas_rag.csv` (9 con ficha esperada y 1 fuera de la guía). El juez es Haiku con `prompts/06_evaluacion.md` en modo equivalencia. Una pregunta es correcta si el juez aprueba y la ficha esperada está entre las citas (o no hay citas, si la pregunta está fuera de la guía). La meta es ≥ 8/10.

```
npm run eval:rag                                              # en proceso, con las variables del .env
npm run eval:rag -- --url https://rutaaccesible-api.vercel.app   # contra la API desplegada
```

El resultado queda en `eval/resultados/rag-AAAA-MM-DD.json` (ignorado por git; se pega en el PR). Una corrida cuesta unos US$0,10.
