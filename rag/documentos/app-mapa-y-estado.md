---
slug: app-mapa-y-estado
titulo: "Cómo usar el mapa de RutaAccesible y qué significa cada estado"
fuente_url: https://rutaaccesible-web.vercel.app
fecha_fuente: 2026-12-19
grupo: app
revisado_el: 2026-12-19
---

# Cómo usar el mapa de RutaAccesible y qué significa cada estado

RutaAccesible es una aplicación web que muestra estacionamientos reservados para personas con discapacidad en Santiago Centro, Providencia, Las Condes y Ñuñoa, con su estado estimado según los reportes de las personas usuarias. Esta ficha explica cómo buscar, cómo leer el mapa y cuáles son los límites de la app.

## ¿Cómo busco estacionamientos cerca de mí en RutaAccesible?

Al abrir RutaAccesible, la app pide permiso para usar la ubicación del teléfono. Si se acepta, busca estacionamientos reservados a 500 metros a la redonda; el radio se puede cambiar a 300 metros, 1 kilómetro o 3 kilómetros, y si no hay resultados la app ofrece ampliar la búsqueda. Si no se comparte la ubicación, se elige una comuna y la búsqueda parte desde un lugar conocido: la Plaza de Armas en Santiago Centro, el Costanera Center en Providencia, la estación Escuela Militar en Las Condes o la Plaza Ñuñoa en Ñuñoa. Los resultados se ven en el mapa y en una lista ordenada por distancia.

## ¿Qué significa cada estado en el mapa de RutaAccesible?

En RutaAccesible, cada estacionamiento muestra un estado estimado con forma, color y texto, para que no dependa solo del color. «Libre probable» (círculo verde con ✓) indica que el reporte vigente más reciente lo dio como libre. «Ocupado reportado» (cuadrado rojo con ✕) indica que alguien lo vio ocupado. «Mal uso reportado» (triángulo naranja con !) indica que lo ocupa un vehículo sin credencial o que algo bloquea el acceso. «Posiblemente no existe» aparece cuando al menos dos reportes vigentes dicen que no hay estacionamiento en ese lugar. «Sin datos recientes» (rombo gris con ?) significa que no hay reportes de los últimos 45 minutos. El estado es una estimación, no una garantía.

## ¿Qué hay en el detalle de un estacionamiento?

Al tocar un estacionamiento en el mapa o en la lista se abre su detalle: comuna, dirección si está registrada, cupos, estado estimado y cuánto tiempo pasó desde el último reporte. Desde ahí se puede ir al lugar con los botones «Ir con Google Maps» o «Ir con Waze», y reportar el estado al llegar. En la primera versión, algunos estacionamientos no tienen dirección registrada; en ese caso la app indica la comuna y el punto en el mapa.

## ¿De dónde salen los datos y qué límites tiene RutaAccesible?

Los estacionamientos de RutaAccesible vienen de OpenStreetMap, un mapa colaborativo y abierto, y el registro todavía es incompleto: en diciembre de 2026 hay más registros en Ñuñoa que en las otras comunas, y en Las Condes casi no hay. Que el mapa no muestre un estacionamiento no significa que no exista. Si no hay conexión, la app muestra el último catálogo guardado en el teléfono, avisando que los estados pueden estar desactualizados. Por privacidad, la ubicación se redondea a unos 100 metros antes de salir del teléfono y no se guarda.

## Fuentes

- RutaAccesible, aplicación en producción: https://rutaaccesible-web.vercel.app (consultada el 19-dic-2026).
- Especificación del proyecto, `spec.md` §4.1 y §7 (repositorio del proyecto).
- OpenStreetMap: https://www.openstreetmap.org (consultado el 19-dic-2026).
