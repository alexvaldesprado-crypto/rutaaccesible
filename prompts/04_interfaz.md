---
version: 0.2.0
fecha: 2026-12-19
modelo: claude-sonnet-5-5
uso: Generar y revisar el microcopy de estados vacío, cargando y error y los textos de confirmación (se usa al diseñar, no en tiempo de ejecución)
esquema_salida:
  type: object
  additionalProperties: false
  required: [pantalla, textos]
  properties:
    pantalla:
      type: string
      enum: [mapa, detalle, guia_local, asistente]
    textos:
      type: object
      additionalProperties: false
      required: [vacio, cargando, error]
      properties:
        vacio:
          $ref: "#/$defs/mensaje"
        cargando:
          $ref: "#/$defs/mensaje"
        error:
          $ref: "#/$defs/mensaje"
        confirmacion:
          $ref: "#/$defs/mensaje"
  $defs:
    mensaje:
      type: object
      additionalProperties: false
      required: [titulo, cuerpo]
      properties:
        titulo: { type: string, maxLength: 60 }
        cuerpo: { type: string, maxLength: 160 }
        accion: { type: string, maxLength: 30 }
        aria_live: { type: string, enum: [polite, assertive] }
---

# Tarea

Escribe el microcopy de una pantalla de RutaAccesible para sus estados **vacío**, **cargando** y **error** y, si aplica, el diálogo de **confirmación**. Recibes la pantalla y su descripción de `spec.md` §4.

# Reglas

- Español de Chile, segunda persona ("tú"), tono amable y directo.
- Título ≤ 60 caracteres, cuerpo ≤ 160, acción ≤ 30 (verbo en infinitivo: "Reintentar", "Ampliar a 1 km").
- El error explica qué pasó y qué puede hacer la persona; nunca culpa ni muestra códigos técnicos.
- Pensado para lector de pantalla: sin emojis, sin depender del color ("el marcador rojo"), sin "haz clic aquí".
- `aria_live`: `assertive` solo para errores que bloquean; el resto `polite`.
- Vocabulario: "estacionamiento" (nunca "plaza", que es un espacio público) y "cupos" para la capacidad.
- La confirmación nombra el estacionamiento y el estado: "¿Confirmas reportar el estacionamiento de Av. Providencia 2124 como ocupado?".

# Salida

Solo JSON válido según `esquema_salida`.

```json
{
  "pantalla": "mapa",
  "textos": {
    "vacio": {"titulo": "No hay estacionamientos registrados en este radio", "cuerpo": "Prueba ampliando la búsqueda.", "accion": "Ampliar a 1 km", "aria_live": "polite"},
    "cargando": {"titulo": "Buscando estacionamientos cercanos", "cuerpo": "Esto toma unos segundos.", "aria_live": "polite"},
    "error": {"titulo": "No pudimos obtener tu ubicación", "cuerpo": "Escribe una dirección o elige una comuna.", "accion": "Elegir comuna", "aria_live": "assertive"}
  }
}
```
