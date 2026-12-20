# Datos de OpenStreetMap para las evals

Copia de las tablas que llenan `seed:osm`, `seed:lugares` y `seed:metro`. El workflow de evals (`.github/workflows/evals.yml`) la carga en un Supabase local, así no depende de Overpass, cuyas instancias públicas fallan a ratos.

| Archivo                | Tabla                                                                           | Filas |
| ---------------------- | ------------------------------------------------------------------------------- | ----- |
| `estacionamientos.csv` | `estacionamientos` (solo `fuente = 'osm'`: reservados y de uso público)         | 1.850 |
| `lugares.csv`          | `lugares` (parques, restaurantes y cafés, atractivos, entretención, bencineras) | 6.472 |
| `estaciones_metro.csv` | `estaciones_metro`                                                              | 126   |

Copia del 20-dic-2026, con las 28 comunas del Gran Santiago con Metro. Datos © OpenStreetMap contributors, licencia [ODbL](https://opendatacommons.org/licenses/odbl/). No incluye datos de usuarios ni reportes.

**Cargar** en una base local recién creada (`supabase start` o `supabase db reset`):

```
eval/datos/cargar.sh "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
```

**Regenerar** después de correr los seeds en local, por ejemplo cuando cambia OSM o una migración agrega columnas:

```
C=supabase_db_rutaaccesible
docker exec $C psql -U postgres -c "\copy (select * from public.estacionamientos where fuente='osm' order by osm_id) to stdout with csv header" > eval/datos/estacionamientos.csv
docker exec $C psql -U postgres -c "\copy (select * from public.lugares order by osm_id) to stdout with csv header" > eval/datos/lugares.csv
docker exec $C psql -U postgres -c "\copy (select * from public.estaciones_metro order by 1) to stdout with csv header" > eval/datos/estaciones_metro.csv
```
