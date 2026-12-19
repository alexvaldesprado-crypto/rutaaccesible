# Plazas propias verificadas

`plazas_propias.csv` contiene las plazas PcD que verificaste en terreno. Se cargan en la base con:

```bash
npm run seed:propias -- --dry   # valida el CSV y cuenta, sin escribir
npm run seed:propias            # upsert en estacionamientos (fuente 'propio', verificado true)
```

Necesita `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno o en `.env`. Repetirlo no duplica nada: el `id` de cada plaza se deriva de su `codigo`.

## Columnas

| Columna         | Formato                                                                          | Ejemplo                                 |
| --------------- | -------------------------------------------------------------------------------- | --------------------------------------- |
| `codigo`        | Único y estable; no lo cambies después de cargar                                 | `CC-01`                                 |
| `comuna`        | `santiago`, `providencia`, `las_condes` o `nunoa`                                | `providencia`                           |
| `lat`, `lng`    | Grados decimales (Google Maps: clic derecho sobre la plaza → copiar coordenadas) | `-33.41772`, `-70.60681`                |
| `direccion`     | Texto libre; entre comillas si lleva comas                                       | `"Av. Andrés Bello 2425, acceso norte"` |
| `capacidad`     | Número de plazas PcD en ese punto (≥ 1)                                          | `2`                                     |
| `verificado_el` | Fecha en que la viste, `AAAA-MM-DD`                                              | `2026-12-19`                            |

Solo direcciones de lugares públicos: nunca datos de personas (patentes, nombres, fotos).
