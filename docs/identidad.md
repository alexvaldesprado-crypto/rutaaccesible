# Identidad de RutaAccesible

Versión 1.0 · 20-dic-2026. Complementa a [`vibe.md`](vibe.md), donde están los design tokens y los patrones de interfaz.

## Nombre

**RutaAccesible**: la app acompaña el trayecto completo, no solo el destino. Primero dónde estacionar (estacionamientos reservados para personas con discapacidad), y después cómo llegar, qué hay cerca y qué conviene saber antes de salir. "Accesible" se refiere al estacionamiento reservado; la guía de lugares es información turística general.

**Promesa:** "Llega tranquilo: sabes dónde estacionar antes de salir."

**Público:** personas con discapacidad o movilidad reducida que manejan o las acompañan, en Santiago Centro, Providencia, Las Condes y Ñuñoa.

## Logo

| Archivo | Uso |
| --- | --- |
| `assets/logo-icono.svg` | Logo principal (esquinas redondeadas), favicon (`frontend/app/icon.svg`) e íconos `any` de la PWA |
| `assets/logo-icono-maskable.svg` | Fondo a sangre con el logo dentro de la zona segura (72 %): ícono `maskable` de Android y `apple-touch-icon` |

- **Concepto:** un pin de destino con la **P** de estacionamiento, y una ruta punteada que llega a él. Dice "aquí puedes estacionar" sin depender de palabras, y la ruta conecta con el nombre.
- **Por qué no usamos el símbolo internacional de accesibilidad en el logo:** es una señal oficial que indica un lugar habilitado. En el logo de una app que solo **estima** el estado de los estacionamientos podría leerse como una certificación. El símbolo aparece en las ilustraciones y en el contenido, no en la marca.
- **Construcción:** pin blanco sobre azul primario (6,67:1); la ruta en verde agua (`ruta`, 3,92:1 sobre el azul, sobre el mínimo de 3:1 de un elemento gráfico).
- **Tamaño mínimo:** 24 px. En la barra de navegación se usa a 32 px; en teléfonos va solo el ícono, y el nombre "RutaAccesible" sigue disponible para lectores de pantalla.
- **No hacer:** cambiar los colores, rotar el pin, poner el logo sobre fotos sin fondo, ni agregarle el símbolo de accesibilidad.
- **Regenerar los PNG:** `npm run identidad -w frontend`. Escribe `frontend/public/iconos/*`, `frontend/app/icon.svg` y las imágenes WebP; los originales de `assets/` no se tocan.

## Paleta

![Paleta](../assets/paleta.svg)

| Token | Color | Uso | Contraste sobre fondo blanco |
| --- | --- | --- | --- |
| `primario` | `#0b5cad` | Marca, botones principales, enlaces, foco | 6,67:1 |
| `texto` | `#1a1f29` | Texto principal | 16,51:1 |
| `texto-suave` | `#4a5260` | Texto secundario | 7,87:1 |
| `superficie` | `#f3f5f8` | Tarjetas y paneles | (fondo) |
| `acento` | `#0f766e` | Verde azulado de las ilustraciones, para acentos | 5,47:1 |
| `ruta` | `#7fd6c8` | Solo gráfico: ruta del logo | 3,92:1 sobre `primario` |
| `exito` / `alerta` / `error` | `#1b6e3a` / `#9a4a00` / `#b3261e` | Estados: libre, aviso, error u ocupado | 6,29 / 6,26 / 6,54 |
| `sin-datos` | `#5b6472` | Estado sin reportes | 5,98:1 |

El azul y el verde salen de las ilustraciones: son los colores de la señalética vial de estacionamientos reservados y de los parques. El color **nunca va solo**: cada estado lleva también texto o un símbolo (WCAG 1.4.1).

## Tipografía

La fuente del sistema (`system-ui`: Roboto en Android, San Francisco en iPhone). No cargamos fuentes web: es más rápido en datos móviles, no depende de un servicio externo y respeta el tamaño de letra que la persona eligió en su teléfono. Las jerarquías se marcan con peso (700 títulos, 600 etiquetas) y tamaño, nunca solo con color.

## Voz y tono

- **Español de Chile y de tú:** "Elige una comuna", "Revisa tu conexión".
- **Claro y breve:** la acción primero. "Reintentar", "Ampliar a 1 km", "Ver tráfico real en Waze".
- **Honesto con la incertidumbre:** "estado **estimado**", "último reporte hace 12 min", "tiempo sin tráfico". Nunca "garantizado" ni "disponible" sin un reporte.
- **Sin culpar a la persona:** "No pudimos cargar…" en vez de "Error".
- **Vocabulario fijo:** "estacionamiento" para el espacio reservado; "cupos" para la capacidad; "plaza" solo para un espacio público (Plaza de Armas). Ver el glosario de los prompts.
- **Seguridad con lenguaje de precaución:** sin rankings de barrios ni adjetivos como "peligroso"; enviamos a la fuente oficial (CEAD) con su fecha.

## Imágenes generadas con IA

Las 3 ilustraciones comparten un estilo plano, de trazo limpio y con la misma paleta de azules y verdes. Los originales están en `assets/`; la app usa versiones WebP livianas (de 9 a 32 KB) en `frontend/public/imagenes/`.

| Original (`assets/`) | Contenido | Dónde se usa | Texto alternativo |
| --- | --- | --- | --- |
| `ia-1-silla-ruedas.jpeg` (2688 × 1512) | Mujer en silla de ruedas con el celular, junto a un auto en un estacionamiento reservado, en una calle con árboles | Mapa, al elegir comuna sin GPS (`silla-ruedas.webp`); README e informe | Decorativa en la app (`alt=""`): el texto vecino explica la acción. En documentos: "Mujer en silla de ruedas consulta la app junto a su auto en un estacionamiento reservado." |
| `ia-2-mapa-vacio.png` (2048 × 2048, fondo transparente) | Lupa sobre un mapa con un pin y signos de pregunta | Mapa, estado vacío "No hay estacionamientos registrados en este radio" (`mapa-vacio.webp`) | Decorativa (`alt=""`) |
| `ia-3-asistente-voz.jpeg` (2048 × 2048) | Persona hablándole al celular; ondas de voz conectadas a íconos de accesibilidad, parque y Metro | Asistente, estado vacío "¿En qué te ayudo?" (`asistente-voz.webp`) | Decorativa (`alt=""`) |

**Criterios de revisión que cumplen:** personas con discapacidad representadas con autonomía (ella conduce y decide), sin dramatizar; sin texto dentro de la imagen (no hay que traducirla ni leerla); sin marcas reales ni personas reconocibles; legibles en tamaño pequeño.

### Origen de las imágenes

Las 3 imágenes las generó Alex con **Gemini** (Google) el **20-dic-2026, a las 12:40 h**, con un solo prompt que pidió las tres:

> para mvp academico necesito 3 imagenes, una persona en silla de ruedas llegando a un estacionamiento, dos una mapa simple con un pin y una lupa, tres una persona hablandole al celular

| Imagen | Parte del prompt | Ajustes posteriores |
| --- | --- | --- |
| `ia-1-silla-ruedas.jpeg` | "una persona en silla de ruedas llegando a un estacionamiento" | Solo se renombró; WebP de 800 px de ancho para la app |
| `ia-2-mapa-vacio.png` | "una mapa simple con un pin y una lupa" | Solo se renombró; WebP de 360 px con transparencia |
| `ia-3-asistente-voz.jpeg` | "una persona hablandole al celular" | Solo se renombró; WebP de 360 px |

El prompt no pedía estilo ni paleta: la coherencia visual entre las tres (ilustración plana, azules y verdes) la puso el modelo, y de ahí se tomaron los colores `acento` y `ruta`. Las imágenes no se editaron a mano.
