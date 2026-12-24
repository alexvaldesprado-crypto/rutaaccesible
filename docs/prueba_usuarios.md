# Prueba con usuarios

Versión 1.0 · 20-dic-2026. Prueba de usabilidad con 3 personas sobre la app en producción (https://rutaaccesible-web.vercel.app). Meta de la fase 3: **5 hallazgos** registrados y corregidos, cada uno en su propio PR.

**Resultado (23-dic-2026): prueba terminada.** Las 3 personas completaron el guion. El único hallazgo fue H1, ya corregido en producción (#64); no surgieron otros. La meta de 5 hallazgos no se alcanzó y queda declarada así: no se inventaron hallazgos para completarla. El resultado se informó de forma resumida, por lo que las tablas de la sección 4 quedan como plantilla.

## 1. Preparación (antes de cada sesión)

- **Participantes:** 3 personas. Ideal: al menos una con discapacidad o movilidad reducida, o que acompañe a alguien que la tenga, y al menos una que maneje en las 4 comunas. Sirven familiares o amigos; no tienen que saber de tecnología.
- **Consentimiento verbal:** explica el objetivo, que se prueba la app y no a la persona, que puede parar cuando quiera y que no se guardan datos que la identifiquen. Registra solo un código (P1, P2, P3) y un perfil general (por ejemplo, "usuaria de silla de ruedas, 40–50 años, maneja").
- **Equipo:** el **teléfono de la persona** si es posible (su navegador y su tamaño de letra), con datos móviles o wifi. Si no, el tuyo.
- **Duración:** 20 a 25 minutos por persona.
- **Tú observas y anotas;** no ayudas salvo que la persona lleve más de 2 minutos bloqueada. Si ayudas, anótalo: eso ya es un hallazgo.
- **Pide que piense en voz alta:** "Cuéntame qué buscas y qué esperas que pase".

### Cuidado con los reportes en producción

Los reportes son reales y cambian el estado que ven otras personas. En la tarea 3, la persona **llega al diálogo de confirmación y toca "Cancelar"**, salvo que esté frente al estacionamiento y vea su estado de verdad. Lo mismo con el asistente: en la tarjeta de confirmación, **"Cancelar"**.

## 2. Guion

**Introducción (leer):** "Esta app muestra los estacionamientos reservados para personas con discapacidad en Santiago Centro, Providencia, Las Condes y Ñuñoa, y tiene una guía y un asistente. Te voy a pedir algunas tareas. No hay respuestas correctas: si algo cuesta, es un problema de la app, no tuyo."

| # | Tarea (leer tal cual) | Éxito si… | Pantalla |
| --- | --- | --- | --- |
| 1 | "Vas a ir a Ñuñoa. Busca un estacionamiento reservado cerca de Plaza Ñuñoa." | Elige Ñuñoa (o usa su ubicación) y ve la lista o el mapa con estacionamientos | Mapa |
| 2 | "Elige uno y dime si está libre u ocupado, y cuándo fue el último reporte." | Abre el detalle y lee el estado estimado y la hora del último reporte | Detalle |
| 3 | "Imagina que llegaste y está libre. Avísale a los demás." (Al llegar al diálogo: "Ahora toca Cancelar".) | Encuentra el botón "Libre" y llega al diálogo de confirmación | Detalle |
| 4 | "Pregúntale al asistente cuánto es la multa por estacionar en un lugar reservado sin credencial." Puede escribir o dictar. | Obtiene una respuesta con su fuente (cita) | Asistente |
| 5 | "Ahora pídele por voz que te recomiende un parque cerca." | Usa "Dictar", la app entiende y responde con un parque | Asistente (voz) |
| 6 | "Quieres ir desde Providencia hasta Plaza de Armas. ¿Cuánto te demoras en auto?" | Usa Guía → Tráfico, obtiene el tiempo y ve el enlace a Waze | Guía local |
| 7 | "Busca una bencinera cerca y averigua dónde ver el precio." | Guía → Bencinas, encuentra el enlace a Bencina en Línea | Guía local |
| 8 | "¿Qué estación de Metro te queda más cerca de ese estacionamiento?" | Usa "Mostrar Metro" en el mapa o lo lee en el detalle | Mapa o Detalle |

**Si sobra tiempo (opcional):** subir el tamaño de letra del teléfono y repetir la tarea 1; o usar el lector de pantalla (TalkBack o VoiceOver) en la tarea 2.

## 3. Preguntas al final

1. Del 1 al 5, ¿qué tan fácil fue usar la app? ¿Por qué?
2. ¿Qué fue lo más confuso o lo que más te costó?
3. ¿Confiarías en el estado "libre" u "ocupado" que muestra? ¿Qué te haría confiar más?
4. ¿Usarías el asistente por voz mientras te preparas para salir? ¿Qué le preguntarías?
5. ¿Falta algo que esperabas encontrar?
6. ¿Se lo recomendarías a alguien? ¿A quién?

## 4. Registro por sesión

Copia esta tabla por cada participante. Resultado: ✅ sin ayuda · ⚠️ con dificultad o con ayuda · ❌ no lo logró.

### P1 — perfil: _…_ · fecha: _…_ · teléfono y navegador: _…_

| Tarea | Resultado | Tiempo aprox. | Qué pasó (citas textuales si las hay) |
| --- | --- | --- | --- |
| 1 Buscar en Ñuñoa | | | |
| 2 Leer estado | | | |
| 3 Reportar (cancelar) | | | |
| 4 Multa (asistente) | | | |
| 5 Parque por voz | | | |
| 6 Tiempo a Plaza de Armas | | | |
| 7 Bencinera y precio | | | |
| 8 Metro más cercano | | | |

Facilidad (1–5): _…_ · Respuestas a las preguntas finales: _…_

### P2 — perfil: _…_ · fecha: _…_ · teléfono y navegador: _…_

_(misma tabla)_

### P3 — perfil: _…_ · fecha: _…_ · teléfono y navegador: _…_

_(misma tabla)_

## 5. Hallazgos

Un hallazgo es un problema observado (no una opinión suelta) que afectó a una tarea. Prioridad: **alta** (impide la tarea), **media** (la demora o confunde), **baja** (molestia menor). Se corrigen los 5 más importantes, cada uno en un PR `f3-hallazgo-N`.

| # | Hallazgo | Quiénes (P1–P3) | Tarea | Prioridad | Corrección | PR | En producción |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | Faltaba el consentimiento para usar el GPS y la voz: el permiso de ubicación se pedía al abrir sin explicar para qué, y no se avisaba que el dictado puede enviar el audio al proveedor del navegador ni que el chat lo procesa Anthropic | Comentario de quienes probaron la app | General (mapa y asistente) | Media | Avisos una sola vez antes de la ubicación y del primer dictado, línea en el chat y página `/privacidad` | #64 | Sí (21-dic-2026) |

Sin otros hallazgos: la prueba terminó el 23-dic-2026 con H1 como único hallazgo.

**Cómo me los pasas:** basta con la tabla de cada sesión, o una nota de voz transcrita. Yo propongo la redacción de los hallazgos, la corrección de cada uno y los PR.
