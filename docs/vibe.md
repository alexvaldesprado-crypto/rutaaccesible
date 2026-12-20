# Vibe y design tokens de RutaAccesible

Versión 1.0 · 20-dic-2026. Identidad, logo e imágenes: [`identidad.md`](identidad.md).

## La sensación que buscamos

**Calma, confianza y rapidez.** La persona suele abrir la app en el auto o a punto de salir, a veces con apuro o con una mano ocupada. Cada pantalla responde una sola pregunta, con la acción principal grande y a la vista.

| Principio | Cómo se nota |
| --- | --- |
| **Primero lo útil** | El mapa abre buscando cerca; la lista dice cuántos hay y a qué distancia antes que cualquier otra cosa |
| **Honesta** | "Estado estimado", hora del último reporte, fuente de cada dato (OpenStreetMap, CNE, CEAD), tiempo "sin tráfico" |
| **Tocable** | Objetivos de 44 px o más, botones de ancho completo en las acciones clave, nada que dependa de gestos finos |
| **Tranquila** | Fondo blanco, un solo azul de acción, sin animaciones (y respeta "reducir movimiento") |
| **Para todas las personas** | WCAG 2.2 AA: contraste, foco visible, teclado, lector de pantalla, color nunca solo |

## Design tokens

Definidos en `frontend/app/globals.css` (`@theme` de Tailwind 4) y usados como clases (`bg-primario`, `text-texto-suave`, `min-h-toque`…). No se escriben colores sueltos en los componentes; la única excepción son los colores oficiales de las líneas de Metro (`frontend/lib/metro.ts`), que siempre llevan el código de la línea escrito.

### Color

| Token | Valor | Contraste (fondo / superficie) | Uso |
| --- | --- | --- | --- |
| `--color-fondo` | `#ffffff` | — | Fondo de la app |
| `--color-superficie` | `#f3f5f8` | — | Tarjetas, paneles, estados vacíos |
| `--color-texto` | `#1a1f29` | 16,51 / 15,12 | Texto principal |
| `--color-texto-suave` | `#4a5260` | 7,87 / 7,21 | Texto secundario, notas de fuente |
| `--color-primario` | `#0b5cad` | 6,67 / 6,11 | Botones, enlaces, pestaña activa |
| `--color-primario-texto` | `#ffffff` | 6,67 sobre primario | Texto de botones primarios |
| `--color-foco` | `#0b5cad` | — | Anillo de foco de 3 px |
| `--color-acento` | `#0f766e` | 5,47 / 5,01 | Acentos (verde de las ilustraciones) |
| `--color-ruta` | `#7fd6c8` | 3,92 sobre primario | Solo gráfico (logo) |
| `--color-exito` | `#1b6e3a` | 6,29 / 5,76 | Estado "libre", confirmaciones |
| `--color-alerta` | `#9a4a00` | 6,26 / 5,73 | Avisos ("no mostramos precios") |
| `--color-error` | `#b3261e` | 6,54 / 5,98 | Errores, estado "ocupado" |
| `--color-sin-datos` | `#5b6472` | 5,98 / 5,48 | Estado sin reportes |

Todos los colores de texto superan 4,5:1 (AA) sobre fondo y superficie.

### Espaciado, forma y movimiento

| Token | Valor | Uso |
| --- | --- | --- |
| `--spacing-toque` | `2.75rem` (44 px) | Alto mínimo de todo lo tocable (`min-h-toque`) |
| Radio | `rounded-md` (6 px) controles, `rounded-lg` (8 px) tarjetas | Forma suave y consistente |
| Espaciado | `gap-2` a `gap-4`, `p-3` / `p-4` en tarjetas | Ritmo de 4 px |
| Foco | `outline: 3px` + `offset 2px` en `:focus-visible` | Siempre visible al usar el teclado |
| Movimiento | Ninguna animación propia; `prefers-reduced-motion` anula transiciones | Calma y accesibilidad |
| Tipografía | `system-ui`; títulos `text-2xl font-bold`, secciones `text-lg font-semibold` | Rápida y respeta el tamaño del teléfono |

## Componentes

- **Botón primario:** `bg-primario text-primario-texto`, `min-h-toque`, texto de acción ("Reintentar", "Calcular tiempo de viaje"). Uno por zona.
- **Botón secundario:** borde `primario` y fondo blanco ("Usar mi ubicación", "Mostrar Metro", sugerencias del asistente).
- **Opciones excluyentes:** radios reales ocultos visualmente con etiquetas de 44 px (radio de búsqueda, tipo de lugar), para que funcionen con teclado y lector de pantalla.
- **Pestañas:** patrón WAI-ARIA (Guía local), con flechas, Inicio y Fin.
- **Marcadores del mapa:** forma y símbolo por estado, no solo color.
- **Enlaces externos:** subrayados y con "(se abre en una pestaña nueva)" para lectores de pantalla; `rel="noopener noreferrer"`.
- **Ilustraciones:** decorativas (`alt=""`), a 128 px en estados vacíos y a todo el ancho al elegir comuna. Nunca llevan información que no esté en el texto.

## Estados de cada pantalla

Cada pantalla implementa sus tres estados (CLAUDE.md, spec §4). Los mensajes dicen qué pasó y qué hacer, sin culpar.

| Pantalla | Vacío | Cargando | Error |
| --- | --- | --- | --- |
| **Mapa** | Ilustración de la lupa y "No hay estacionamientos registrados en este radio", con el botón "Ampliar a …". Sin GPS: ilustración principal y botones de comuna | "Cargando estacionamientos…" con lista esqueleto | "No pudimos cargar los estacionamientos…" con Reintentar; sin red, el catálogo guardado y su fecha |
| **Detalle** | "Aún no hay reportes; sé el primero." | "Cargando el estacionamiento…" | "No pudimos cargar el estacionamiento…" con Reintentar |
| **Asistente** | Ilustración de voz, "¿En qué te ayudo?" y 3 preguntas sugeridas | "Escribiendo…" y luego "Revisando la respuesta…" | "No pudimos conectarnos…"; dictado fallido: "Puedes escribir tu pregunta" |
| **Guía local** | Por pestaña: "No encontramos parques a menos de 1,5 km", "No encontramos bencineras a menos de 3 km", Tráfico "Elige un destino…" | "Buscando parques…", "Buscando bencineras…", "Calculando la ruta…" | "No pudimos cargar … Sin conexión / El servicio no respondió" con Reintentar |

## Accesibilidad (lista de chequeo por PR)

- Contraste AA verificado con la tabla de arriba; color nunca como único indicador.
- Todo se usa con teclado; foco visible; orden lógico.
- `role="status"` o `aria-live` en cambios de estado; `role="alert"` en errores.
- Objetivos táctiles de 44 px o más.
- Textos en español de Chile; `lang="es-CL"`.
- Probado a 360 px de ancho (la barra de navegación muestra solo el ícono del logo en teléfonos).
